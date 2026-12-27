// smoke パート2108（CB08-u05：CB08 組4の9枚 + CB08-049/059の2節）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    enableSoulCore,
    handleAction,
    refreshLevelAsOverrides,
} from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { isBurstSetImmune } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"

// 対象カード
const C010 = "CB08-010" // 仮面ライダージオウ クウガアーマー
const C011 = "CB08-011" // 仮面ライダージオウ ディケイドアーマー
const C046 = "CB08-046" // 仮面ライダーギャレン
const CX02 = "CB08-X02" // 仮面ライダージオウII

// 補助カード
const VANILLA = "BS01-002" // 赤・コスト1・BP1000・シンボル1
const KAMEN_RED6 = "CB08-010" // 赤・コスト6・仮面
const BLADE = "CB08-047" // 仮面ライダーブレイド（黄・四道）
const HIGH_BP = "CB08-X03" // 黄・Lv1 BP13000・コスト13
const DRAW_MAGIC = "BS01-117" // 赤マジック（2ドロー）

function createGame(deckCount = 30) {
    const s = rawCreateGame("g2108", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: deckCount + 4 }, p2: { [VANILLA]: 34 } })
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
    while (state.pendingChoice !== null && guard < 30) {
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

function yieldFlashTo(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    let guard = 0
    while (state.isFlashTiming && state.priorityPlayer !== pid && guard < 10) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパスが通ること: ${err}`)
        guard++
    }
}

// ===== 1. CB08-010 仮面ライダージオウ クウガアーマー（FCB08-1：ownDeck）=====
{
    // e1: 【チェンジ】で系統「仮面」の自スピリットのシンボルを赤2つにし、回復状態で入れ替える
    const state = createGame(25)
    const ally = inst("CB08-006", 2) // 赤・コスト4・仮面
    state.players.p1.field.spirits.push(ally)
    state.players.p1.hand = [C010]
    state.players.p1.reserve = 6
    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "アタック宣言")
    yieldFlashTo(state, "p1")
    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-010-e1" })
    assert(err === null, `CB08-010 e1 チェンジが通ること: ${err}`)
    resolveAll(state)
    const swapped = state.players.p1.field.spirits.find((s) => s.cardId === C010)
    assert(swapped !== undefined && !swapped.isRested, "CB08-010 e1: 回復状態で入れ替わったこと")
    assert(instanceSymbolCount(swapped!) === 2, "CB08-010 e1: バトル中シンボルが赤2つになったこと")

    // e2: デッキ20枚以上でシンボル1つの相手スピリットを破壊できる
    const s2 = createGame(20)
    const kuuga = inst(C010, 3) // Lv2
    const enemy1 = inst(VANILLA, 1) // シンボル1
    s2.players.p1.field.spirits.push(kuuga)
    s2.players.p2.field.spirits.push(enemy1)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: kuuga.instanceId }) === null, "アタック宣言")
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.length === 0, "CB08-010 e2: デッキ20枚以上でシンボル1つの相手を破壊したこと")

    // e2 非動作: デッキ19枚以下では破壊しない
    const s3 = createGame(19)
    const kuuga3 = inst(C010, 3) // Lv2
    const enemy3 = inst(VANILLA, 1)
    s3.players.p1.field.spirits.push(kuuga3)
    s3.players.p2.field.spirits.push(enemy3)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kuuga3.instanceId }) === null, "アタック宣言")
    resolveAll(s3)
    assert(s3.players.p2.field.spirits.length === 1, "CB08-010 e2: デッキ19枚では破壊しないこと")
}

// ===== 2. CB08-011 仮面ライダージオウ ディケイドアーマー（FCB08-1：burstSetImmunity.ownDeckAtLeast）=====
{
    // e1: デッキ10枚以上ならセット中バースト耐性あり、9枚なら耐性なし
    const s1 = createGame(10)
    s1.players.p1.burst = C011
    s1.players.p1.burstSet = true
    assert(isBurstSetImmune(s1, "p1", C011, "p2"), "CB08-011 e1: デッキ10枚以上で相手効果耐性あり")
    assert(!isBurstSetImmune(s1, "p1", C011, "p1"), "CB08-011 e1: 自分の効果には耐性なし")
    s1.players.p1.deck.pop() // 9枚にする
    assert(!isBurstSetImmune(s1, "p1", C011, "p2"), "CB08-011 e1: デッキ9枚では耐性なし")

    // e2: バースト発動（相手の手札が増えた後）で自手札枚数ぶんBP10000以下を破壊して無償召喚
    const s2 = createGame(20)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.players.p1.burst = C011
    s2.players.p1.burstSet = true
    s2.players.p1.hand = [VANILLA, VANILLA] // 2枚
    s2.players.p2.hand = [DRAW_MAGIC]
    s2.players.p2.reserve = 10
    s2.players.p2.field.spirits.push(inst(VANILLA, 1), inst(VANILLA, 1), inst(HIGH_BP, 1))
    const mErr = handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(mErr === null, `相手マジック使用が通ること: ${mErr}`)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === C011), "CB08-011 e2: バースト後に無償召喚されたこと")
    assert(
        s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.cardId === HIGH_BP,
        "CB08-011 e2: 手札2枚ぶんBP10000以下2体を破壊しBP13000は残ったこと",
    )

    // e3: Lv2アタック時にBP9000以下を破壊（BP13000は不可）
    const s3 = createGame(20)
    const dec2 = inst(C011, 3) // Lv2
    s3.players.p1.field.spirits.push(dec2)
    s3.players.p2.field.spirits.push(inst(VANILLA, 1), inst(HIGH_BP, 1))
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: dec2.instanceId }) === null, "Lv2アタック宣言")
    resolveAll(s3)
    assert(
        s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]!.cardId === HIGH_BP,
        "CB08-011 e3: Lv2アタック時でBP9000以下のみ破壊したこと",
    )

    // e4: Lv3アタック時にBP12000以上を破壊（BP1000は不可）
    const s4 = createGame(20)
    const dec3 = inst(C011, 4) // Lv3
    s4.players.p1.field.spirits.push(dec3)
    s4.players.p2.field.spirits.push(inst(VANILLA, 1), inst(HIGH_BP, 1))
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: dec3.instanceId }) === null, "Lv3アタック宣言")
    resolveAll(s4)
    assert(
        s4.players.p2.field.spirits.length === 1 && s4.players.p2.field.spirits[0]!.cardId === VANILLA,
        "CB08-011 e4: Lv3アタック時でBP12000以上のみ破壊したこと",
    )
}

// ===== 3. CB08-X02 仮面ライダージオウII（FCB08-1：symbolAddGrant + ownDeck）=====
{
    // e1 + e2: 《煌臨：赤＆コスト5以上》→ 手札/トラッシュの仮面4枚をデッキ下に戻し、2体破壊
    const state = createGame(20)
    enableSoulCore(state)
    const host = inst(KAMEN_RED6, 1) // 赤・コスト6（Lv1なのでアタック時誘発なし）
    state.players.p1.field.spirits.push(host)
    state.players.p1.hand = [CX02, C010, C011]
    state.players.p1.trashCards = [C010, C011]
    state.players.p2.field.spirits.push(inst(VANILLA, 1), inst(HIGH_BP, 1), inst(VANILLA, 1))
    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    yieldFlashTo(state, "p1")
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `CB08-X02 e1 煌臨が通ること: ${kErr}`)
    // 手札2枚+トラッシュ2枚=4枚を戻す → 4/2=2体破壊
    resolveAll(state, (opts) => opts.find((o) => o.includes("トラッシュ")) ?? opts[0]!)
    assert(state.players.p1.field.spirits[0]!.cardId === CX02, "CB08-X02 e1: 煌臨できたこと")
    assert(state.players.p1.deck.length === 22 || state.players.p1.deck.length === 24, `CB08-X02 e2: カードをデッキ下に戻したこと (got ${state.players.p1.deck.length})`)
    assert(state.players.p2.field.spirits.length <= 2, `CB08-X02 e2: 戻した枚数÷2体を破壊できたこと (rest=${state.players.p2.field.spirits.length})`)

    // e3: アタック中のみデッキ10枚につき赤シンボル+1、アタック中の枚数変化に追随
    const s2 = createGame(25)
    const zio2 = inst(CX02, 2) // Lv2
    s2.players.p1.field.spirits.push(zio2)
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(zio2) === 1, "CB08-X02 e3: 非アタック時はシンボル1")
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: zio2.instanceId }) === null, "アタック宣言")
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(zio2) === 3, `CB08-X02 e3: デッキ25枚で1+2=3シンボル (got ${instanceSymbolCount(zio2)})`)
    s2.players.p1.deck.splice(0, 6) // 19枚に減らす
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(zio2) === 2, `CB08-X02 e3: アタック中にデッキ19枚へ減ると1+1=2シンボルへ追随 (got ${instanceSymbolCount(zio2)})`)
}

// ===== 4. CB08-046 仮面ライダーギャレン（FCB08-12：ownInBattleMatches）=====
{
    // e1: 召喚時に手札の「四道」スピリットを手元に置き、1枚ドロー
    const s1 = createGame(20)
    s1.players.p1.hand = [C046, BLADE]
    s1.players.p1.reserve = 5
    const sumErr = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(sumErr === null, `CB08-046 召喚が通ること: ${sumErr}`)
    resolveAll(s1)
    assert(s1.players.p1.tegamoto.includes(BLADE), "CB08-046 e1: 手札の四道スピリットを手元に置いたこと")
    assert(s1.players.p1.hand.length === 1, "CB08-046 e1: 置いたことで1枚ドローしたこと")

    // e2: お互いのアタックステップで「ブレイド」がバトル中（アタック中・ブロック中）なら相手スピリット効果耐性
    const s2 = createGame(20)
    const garren = inst(C046, 2) // Lv2
    const blade = inst(BLADE, 1)
    const other = inst(VANILLA, 1)
    const enemyAtk = inst(VANILLA, 1)
    s2.players.p1.field.spirits.push(garren, blade, other)
    s2.players.p2.field.spirits.push(enemyAtk)
    toAttackPhase(s2)
    // ブレイド以外がアタック中 → 耐性なし
    assert(handleAction(s2, "p1", { type: "attack", instanceId: other.instanceId }) === null, "非ブレイドアタック")
    const { hasFullEffectImmunity } = require("../../shared/rules/resistance") as typeof import("../../shared/rules/resistance")
    assert(!hasFullEffectImmunity(s2, "p1", garren, "spirit", "opponent"), "CB08-046 e2: ブレイド以外のバトル中は耐性なし")
    // ブレイドがアタック中 → 相手スピリット耐性あり、相手マジックは耐性なし
    const s2b = createGame(20)
    const garrenB = inst(C046, 2)
    const bladeB = inst(BLADE, 1)
    s2b.players.p1.field.spirits.push(garrenB, bladeB)
    toAttackPhase(s2b)
    assert(handleAction(s2b, "p1", { type: "attack", instanceId: bladeB.instanceId }) === null, "ブレイドアタック")
    assert(hasFullEffectImmunity(s2b, "p1", garrenB, "spirit", "opponent"), "CB08-046 e2: ブレイドがアタック中は相手スピリット効果耐性あり")
    assert(!hasFullEffectImmunity(s2b, "p1", garrenB, "magic", "opponent"), "CB08-046 e2: 相手マジックには耐性なし")
    // 相手ターンにブレイドがブロック中 → 相手スピリット耐性あり
    const s2c = createGame(20)
    const garrenC = inst(C046, 2)
    const bladeC = inst(BLADE, 1)
    const enemyAtkC = inst(VANILLA, 1)
    s2c.players.p1.field.spirits.push(garrenC, bladeC)
    s2c.players.p2.field.spirits.push(enemyAtkC)
    s2c.turnPlayer = "p2"
    toAttackPhase(s2c)
    assert(handleAction(s2c, "p2", { type: "attack", instanceId: enemyAtkC.instanceId }) === null, "相手アタック")
    while (s2c.isFlashTiming) assert(handleAction(s2c, s2c.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    assert(handleAction(s2c, "p1", { type: "block", instanceId: bladeC.instanceId }) === null, "ブレイドブロック")
    assert(hasFullEffectImmunity(s2c, "p1", garrenC, "spirit", "opponent"), "CB08-046 e2: ブレイドがブロック中も相手スピリット効果耐性あり")

    // e3: Lv3アタック時に相手スピリット1体をBP-10000し、BP0になったら破壊
    const s3 = createGame(20)
    const garren3 = inst(C046, 5) // Lv3
    const lowEnemy = inst(VANILLA, 1) // BP1000 -> 0で破壊
    s3.players.p1.field.spirits.push(garren3)
    s3.players.p2.field.spirits.push(lowEnemy)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: garren3.instanceId }) === null, "Lv3ギャレンアタック")
    resolveAll(s3)
    assert(s3.players.p2.field.spirits.length === 0, "CB08-046 e3: BP-10000でBP0になり破壊されたこと")

    // e3 非破壊: BP13000には-10000してもBP3000で破壊されない
    const s4 = createGame(20)
    const garren4 = inst(C046, 5)
    const highEnemy = inst(HIGH_BP, 1) // BP13000
    s4.players.p1.field.spirits.push(garren4)
    s4.players.p2.field.spirits.push(highEnemy)
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: garren4.instanceId }) === null, "Lv3ギャレンアタック(高BP相手)")
    resolveAll(s4)
    assert(s4.players.p2.field.spirits.length === 1, "CB08-046 e3: BP0にならなければ破壊されないこと")
}

// ===== 5. CB08-059 スタッグハードスマッシュ #1（コスト6以下の相手の効果で破壊されない）=====
{
    const { destroyDenial } = require("../../server/src/logic/destroyGate") as typeof import("../../server/src/logic/destroyGate")
    const s = createGame(20)
    const stag = inst("CB08-059", 1) // Lv1
    const oppCost6 = inst(C010, 1) // コスト6
    const oppCost7 = inst(CX02, 1) // コスト7
    const oppBrave4 = inst("CB08-070", 0) // ブレイヴ・コスト4
    s.players.p1.field.spirits.push(stag)
    s.players.p2.field.spirits.push(oppCost6, oppCost7)
    // コスト6の相手スピリットの効果 → 破壊されない
    s.currentEffectSource = { pid: "p2", type: "spirit", instanceId: oppCost6.instanceId, cardId: C010 }
    assert(destroyDenial(s, { ownerPid: "p1", target: stag, cause: "effect", actorPid: "p2", sourceType: "spirit" }) !== null, "CB08-059 e1: コスト6の相手スピリット効果では破壊されない")
    // コスト7の相手スピリットの効果 → 破壊される
    s.currentEffectSource = { pid: "p2", type: "spirit", instanceId: oppCost7.instanceId, cardId: CX02 }
    assert(destroyDenial(s, { ownerPid: "p1", target: stag, cause: "effect", actorPid: "p2", sourceType: "spirit" }) === null, "CB08-059 e1: コスト7の相手スピリット効果では破壊される")
    // コスト6のスピリットにコスト4のブレイヴを合体（合計コスト10） → 破壊される
    oppCost6.braveRefs = [{ slot: "single", instanceId: oppBrave4.instanceId }]
    s.players.p2.field.combinedBraves.push(oppBrave4)
    refreshLevelAsOverrides(s)
    s.currentEffectSource = { pid: "p2", type: "spirit", instanceId: oppCost6.instanceId, cardId: C010 }
    assert(destroyDenial(s, { ownerPid: "p1", target: stag, cause: "effect", actorPid: "p2", sourceType: "spirit" }) === null, "CB08-059 e1: 合体でコスト10になった相手スピリットの効果では破壊される")
    // コスト4の相手マジック → 破壊されない
    s.currentEffectSource = { pid: "p2", type: "magic", cardId: DRAW_MAGIC }
    assert(destroyDenial(s, { ownerPid: "p1", target: stag, cause: "effect", actorPid: "p2", sourceType: "magic" }) !== null, "CB08-059 e1: コスト4の相手マジックでは破壊されない")
    // 自分のコスト6スピリットの効果 → 相手限定なので破壊される
    s.currentEffectSource = { pid: "p1", type: "spirit", instanceId: oppCost6.instanceId, cardId: C010 }
    assert(destroyDenial(s, { ownerPid: "p1", target: stag, cause: "effect", actorPid: "p1", sourceType: "spirit" }) === null, "CB08-059 e1: 自分の効果には耐性なし")
    delete s.currentEffectSource
}

// ===== 6. CB08-049 オウルハードスマッシュ #2（Lv2『お互いのアタックステップ開始時』動的BP-1000）=====
{
    const { effectiveBp } = require("../../shared/rules/bp") as typeof import("../../shared/rules/bp")
    const s = createGame(20)
    const owl1 = inst("CB08-049", 2) // Lv2 オウルハードスマッシュ
    const owl2 = inst("CB08-049", 1) // 同名2体目（種類数は増えない）
    const stag = inst("CB08-059", 1) // スタッグハードスマッシュ（2種類目）
    const enemy = inst(C010, 1) // BP5000
    s.players.p1.field.spirits.push(owl1, owl2, stag)
    s.players.p2.field.spirits.push(enemy)
    toAttackPhase(s)
    resolveAll(s)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", enemy) === 3000, `CB08-049 e2: 異なる2種類でBP-2000→3000 (got ${effectiveBp(s, "p2", enemy)})`)
    // 途中でスタッグが離れると1種類になりBP-1000→4000に追随する（Q13579）
    s.players.p1.field.spirits = [owl1, owl2]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", enemy) === 4000, `CB08-049 e2: 1種類に減るとBP-1000→4000へ変化 (got ${effectiveBp(s, "p2", enemy)})`)
    // BP0になっても破壊されない（Q13578）
    const lowEnemy = inst(VANILLA, 1) // BP1000
    s.players.p2.field.spirits.push(lowEnemy)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lowEnemy) === 0, "CB08-049 e2: BP1000がBP0になること")
    assert(s.players.p2.field.spirits.includes(lowEnemy), "CB08-049 e2: BP0になっても破壊されないこと")
}

// ===== 7. CB08-076 タイムブレーク（revealedAs 色不問＋トラッシュ扱い・ownAttackerBp）=====
{
    const { matchesPick } = require("../../server/src/logic/actions/revealAction") as typeof import("../../server/src/logic/actions/revealAction")
    const { resolveAction } = require("../../server/src/logic/EffectModules") as typeof import("../../server/src/logic/EffectModules")
    const s = createGame(20)
    const kamenSpiritPick = { cardType: "spirit" as const, family: "仮面" }
    // 7a. 自分の効果（赤以外の紫効果でも）でデッキからオープンされたとき仮面スピリット扱い
    s.currentEffectSource = { pid: "p1", type: "spirit", colors: ["purple"] }
    assert(matchesPick("CB08-076", kamenSpiritPick, undefined, undefined, s, "p1", null, "revealed"), "CB08-076 e1: 自分の紫効果オープンで仮面スピリット扱い")
    // 相手の効果でオープンされたときは扱いなし
    s.currentEffectSource = { pid: "p2", type: "spirit", colors: ["red"] }
    assert(!matchesPick("CB08-076", kamenSpiritPick, undefined, undefined, s, "p1", null, "revealed"), "CB08-076 e1: 相手効果オープンでは仮面スピリット扱いなし")
    delete s.currentEffectSource
    // 7b. トラッシュにあるとき仮面スピリット扱い → 手札回収でき、召喚はできない（Q26287）
    s.players.p1.trashCards = ["CB08-076"]
    assert(matchesPick("CB08-076", kamenSpiritPick, undefined, undefined, s, "p1", null, "trash"), "CB08-076 e1: トラッシュで仮面スピリット扱い")
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1, pick: kamenSpiritPick }, "test")
    assert(s.players.p1.trashCards.includes("CB08-076") && s.players.p1.field.spirits.length === 0, "CB08-076 e1: 本来マジックなのでトラッシュから召喚できない(Q26287)")
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: kamenSpiritPick }, "test")
    assert(s.players.p1.hand.includes("CB08-076") && !s.players.p1.trashCards.includes("CB08-076"), "CB08-076 e1: 仮面スピリットとしてトラッシュから手札回収できる")
}
{
    // 7c. フラッシュ：非ジオウアタック時はBP6000以下のみ、ジオウアタック時はBP6000+ジオウBP以下を破壊（Q26288）
    const s = createGame(20)
    const zio = inst(CX02, 1) // 仮面ライダージオウII Lv1 BP7000
    const enemy5000 = inst(C010, 1) // BP5000
    const enemy13000 = inst(C011, 5) // Lv3 BP13000
    s.players.p1.field.spirits.push(zio)
    s.players.p2.field.spirits.push(enemy5000, enemy13000)
    s.players.p1.hand.push("CB08-076")
    s.players.p1.reserve = 10
    // アタック前（メインステップ・ジオウ非アタック）：BP13000は破壊できず、BP5000のみ破壊される
    const e1 = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.indexOf("CB08-076"), timing: "flash" })
    assert(e1 === null, `CB08-076 e2 非アタック時フラッシュが通ること: ${e1}`)
    resolveAll(s)
    assert(!s.players.p2.field.spirits.includes(enemy5000) && s.players.p2.field.spirits.includes(enemy13000), "CB08-076 e2: 非ジオウアタック時はBP6000以下のみ破壊")
    // ジオウアタック中：上限 6000 + 7000 = 13000 → BP13000 を破壊できる
    toAttackPhase(s)
    s.players.p1.hand.push("CB08-076")
    assert(handleAction(s, "p1", { type: "attack", instanceId: zio.instanceId }) === null, "ジオウアタック宣言")
    yieldFlashTo(s, "p1")
    const e2 = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.indexOf("CB08-076"), timing: "flash" })
    assert(e2 === null, `CB08-076 e2 ジオウアタック時フラッシュが通ること: ${e2}`)
    resolveAll(s)
    assert(!s.players.p2.field.spirits.includes(enemy13000), "CB08-076 e2: ジオウ(BP7000)アタック中はBP13000を破壊できる(Q26288)")
}

// ===== 8. CB08-053 仮面ライダーブレイド ジャックフォーム（FCB08-14：破壊した相手の召喚時効果を自分のチェンジ効果として発揮）=====
{
    const s = createGame(20)
    const ally = inst("CB08-046", 1) // 黄・コスト5・仮面・四道
    const oppTarget = inst("CB08-046", 1) // BP4000・召喚時(手札の四道を手元→1ドロー)持ち
    s.players.p1.field.spirits.push(ally)
    s.players.p2.field.spirits.push(oppTarget)
    s.players.p1.hand = ["CB08-053", "CB08-051"] // CB08-051 は四道スピリット
    s.players.p1.reserve = 10
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "CB08-053 e1 アタック宣言")
    yieldFlashTo(s, "p1")
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-053-e1" })
    assert(err === null, `CB08-053 e1 チェンジが通ること: ${err}`)
    resolveAll(s)
    assert(!s.players.p2.field.spirits.includes(oppTarget), "CB08-053 e1: BP-10000でBP0になり破壊されたこと")
    assert(s.players.p1.tegamoto.includes("CB08-051"), "CB08-053 e1: 破壊した相手の召喚時効果を自分の効果として発揮し手元に置けたこと(Q13592)")
    assert(s.players.p1.deck.length === deckBefore - 1, "CB08-053 e1: 借りた召喚時効果で1枚ドローしたこと")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB08-053" && !x.isRested), "CB08-053 e1: 回復状態で入れ替わったこと")
}
{
    // CB08-053 e2: Lv2/Lv3アタック時、Lv2/Lv3の相手スピリットはブロックできない（Lv1はブロック可）
    const s = createGame(20)
    const jack = inst("CB08-053", 3) // Lv2
    const oppLv2 = inst("CB08-010", 3) // Lv2
    const oppLv1 = inst(VANILLA, 1) // Lv1
    s.players.p1.field.spirits.push(jack)
    s.players.p2.field.spirits.push(oppLv2, oppLv1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: jack.instanceId }) === null, "CB08-053 e2 アタック宣言")
    resolveAll(s)
    while (s.isFlashTiming) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    }
    assert(handleAction(s, "p2", { type: "block", instanceId: oppLv2.instanceId }) !== null, "CB08-053 e2: Lv2相手スピリットはブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppLv1.instanceId }) === null, "CB08-053 e2: Lv1相手スピリットはブロックできる")
}

// ===== 9. CB08-070 醒剣ブレイラウザー（合体条件 仮面＆四道・チェンジコスト0・FCB08-14 破壊した相手のアタック時効果）=====
{
    const { matchesBraveCondition } = require("../../shared/rules/level") as typeof import("../../shared/rules/level")
    const s = createGame(20)
    const blade = inst("CB08-046", 1) // 仮面＆四道・コスト5
    const kuuga = inst("CB08-010", 1) // 仮面のみ（四道なし）
    s.players.p1.field.spirits.push(blade, kuuga)
    assert(matchesBraveCondition(s, "p1", blade, "CB08-070") === true, "CB08-070: 仮面＆四道に合体できる")
    assert(matchesBraveCondition(s, "p1", kuuga, "CB08-070") === false, "CB08-070: 仮面のみには合体できない")
    // e1: 合体中【チェンジ】でブレイヴコスト0（コスト5+4=9でもコスト6以下チェンジで入れ替え可）
    const rouzer = inst("CB08-070", 0)
    blade.braveRefs = [{ slot: "single", instanceId: rouzer.instanceId }]
    s.players.p1.field.combinedBraves.push(rouzer)
    // e2: 合体アタック時 BP-5000で相手CB08-010(Lv1 BP5000)を破壊→Lvを無視してCB08-010のアタック時(シンボル1相手破壊)を発揮
    const oppKuuga = inst("CB08-010", 1) // Lv1 BP5000（Lv2-3アタック時効果持ち）
    const oppSub = inst(VANILLA, 1) // シンボル1の別相手スピリット
    s.players.p2.field.spirits.push(oppKuuga, oppSub)
    s.interactiveTargets = false // 非対話で自動選択（BP5000の相手を破壊→借りた効果で残り1体を破壊）
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: blade.instanceId }) === null, "CB08-070 e2 合体アタック宣言")
    resolveAll(s)
    // oppKuuga が破壊され、借りたアタック時効果で oppSub も破壊されている（あるいは両方破壊）
    assert(s.players.p2.field.spirits.length === 0, `CB08-070 e2: 破壊した相手のLv2-3アタック時効果をLv無視で発揮し追加破壊したこと (rest=${s.players.p2.field.spirits.length})`)
    // e1 確認：フラッシュでCB08-010(コスト6以下チェンジ)がコスト5+4=9の合体bladeと入れ替えられる
    s.players.p1.hand = ["CB08-010"]
    s.players.p1.reserve = 10
    yieldFlashTo(s, "p1")
    const chErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-010-e1" })
    assert(chErr === null, `CB08-070 e1: コスト5+4合体スピリットをコスト6以下チェンジで入れ替えられること: ${chErr}`)
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB08-010"), "CB08-070 e1: ブレイヴコスト0扱いで入れ替え完了")
}

// ===== 10. CB08-051 仮面ライダーブレイド ［2］（召喚時手元＋1ドロー・手元からのアタック時効果＋フラッシュアタック時 Q13587）=====
{
    const { activatableAbilities } = require("../../shared/rules/activation") as typeof import("../../shared/rules/activation")
    const s = createGame(20)
    s.players.p1.hand = ["CB08-051", "CB08-X03", "CB08-046"] // CB08-X03(キングフォーム), CB08-046(ギャレン) は四道
    s.players.p1.reserve = 10
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "CB08-051 召喚")
    resolveAll(s)
    assert(s.players.p1.tegamoto.length === 1, "CB08-051 e1: 手札の四道スピリットを手元に置いたこと")
    assert(s.players.p1.deck.length === deckBefore - 1, "CB08-051 e1: 手元に置いたことで1枚ドローしたこと")

    // e2 Case B: 手元の CB08-X03（フラッシュ『このスピリットのアタック時』）を借りて、バトル中フラッシュで2回起動する（Q13587）
    const blade2 = s.players.p1.field.spirits.find((x) => x.cardId === "CB08-051")!
    blade2.cores = 3 // Lv2
    s.players.p1.tegamoto = ["CB08-X03", "CB08-046", "CB08-051"] // キングフォーム＋捨てる用の2枚
    const oppVictim = inst(VANILLA, 1)
    s.players.p2.field.spirits.push(oppVictim)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: blade2.instanceId }) === null, "CB08-051 e2 アタック宣言")
    // 選択肢から CB08-X03 のフラッシュ『アタック時』を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "CB08-051 e2: 手元の効果選択が出ること")
    const flashOpt = s.pendingChoice!.options!.find((o) => o.includes("CB08-X03-e3"))!
    assert(flashOpt !== undefined, "CB08-051 e2: CB08-X03 のフラッシュ『アタック時』が選択肢にあること")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: flashOpt }) === null, "フラッシュ効果を選択")
    resolveAll(s)
    yieldFlashTo(s, "p1")
    const abilities1 = activatableAbilities(s, "p1", blade2)
    assert(abilities1.some((a) => a.effectId === "borrowed:CB08-X03:CB08-X03-e3"), "CB08-051 e2: 借りたフラッシュ『アタック時』が起動候補に出ること(Q13587)")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: blade2.instanceId, effectId: "borrowed:CB08-X03:CB08-X03-e3" }) === null, "借りたフラッシュ効果 1回目起動")
    resolveAll(s)
    yieldFlashTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: blade2.instanceId, effectId: "borrowed:CB08-X03:CB08-X03-e3" }) === null, "借りたフラッシュ効果 2回目起動(Q13587)")
    resolveAll(s)
    assert(s.players.p1.tegamoto.length === 1, `CB08-051 e2: 2回起動で手元が2枚トラッシュに置かれたこと (rest=${s.players.p1.tegamoto.length})`)
}

// ===== 11. CB08-X06 ジョーカー（バースト ライフ減少コア数ぶんボイド＋消滅2ドロー＋召喚・Lv2-3アタック時 疲労破壊＋借りたアタック時）=====
{
    const { activatableAbilities } = require("../../shared/rules/activation") as typeof import("../../shared/rules/activation")
    const s = createGame(20)
    enableSoulCore(s)
    s.players.p1.burst = "CB08-X06"
    s.players.p1.burstSet = true
    const oppSmall = inst(VANILLA, 2) // 通常コア2個（ライフ2減で2個ボイド→消滅！）
    const oppSoul = inst(C010, 1) // ソウルコア1個（除外対象）
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSoul.instanceId }
    s.players.p2.field.spirits.push(oppSmall, oppSoul)
    const deckBefore = s.players.p1.deck.length
    // p2 の2シンボルスピリット（CB08-X02 Lv2・デッキ10枚で赤シンボル2）でアタックし、p1 がライフで受けてバースト発動
    s.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    const oppAtk = inst(CX02, 2) // Lv2: アタック中 デッキ10枚につき赤+1 → 2シンボル
    s.players.p2.field.spirits.push(oppAtk)
    s.turnPlayer = "p2"
    s.interactiveTargets = false
    toAttackPhase(s)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "CB08-X06 e1: 相手2シンボルアタック")
    while (s.isFlashTiming) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "CB08-X06 e1: ライフで受ける")
    resolveAll(s)
    assert(!s.players.p2.field.spirits.includes(oppSmall), "CB08-X06 e1: ライフ減少2ぶんの通常コアをボイドへ置き消滅させたこと")
    assert(s.players.p2.field.spirits.includes(oppSoul), "CB08-X06 e1: ソウルコアはボイドに置かれないこと")
    assert(s.players.p1.deck.length === deckBefore - 2, "CB08-X06 e1: 消滅させたので2枚ドローしたこと")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB08-X06"), "CB08-X06 e1: バースト後に無償召喚されたこと")

    // e2: Lv2アタック時、疲労状態の相手CB08-X03を破壊し、借りたフラッシュ『アタック時』をバトル中起動できる（Q13655）
    const joker = s.players.p1.field.spirits.find((x) => x.cardId === "CB08-X06")!
    joker.cores = 2 // Lv2
    const oppKing = inst("CB08-X03", 1)
    oppKing.isRested = true
    const oppReady = inst(VANILLA, 1) // 回復状態は対象外
    s.players.p2.field.spirits = [oppKing, oppReady]
    s.players.p1.tegamoto = ["CB08-046"]
    s.turnPlayer = "p1"
    s.interactiveTargets = false
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: joker.instanceId }) === null, "CB08-X06 e2 アタック宣言")
    resolveAll(s)
    assert(!s.players.p2.field.spirits.includes(oppKing) && s.players.p2.field.spirits.includes(oppReady), "CB08-X06 e2: 疲労状態の相手のみ破壊したこと")
    yieldFlashTo(s, "p1")
    assert(activatableAbilities(s, "p1", joker).some((a) => a.effectId === "borrowed:CB08-X03:CB08-X03-e3"), "CB08-X06 e2: 破壊したCB08-X03のフラッシュ『アタック時』をLv無視で得たこと(Q13655)")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: joker.instanceId, effectId: "borrowed:CB08-X03:CB08-X03-e3" }) === null, "CB08-X06 e2: 借りたフラッシュ『アタック時』を起動できること")
    resolveAll(s)
}

console.log("✅ part2108 pass")
