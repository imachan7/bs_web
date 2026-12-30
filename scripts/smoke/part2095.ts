// smoke パート2095（CB07-u03：CB07 の部品待ち10枚 + FCB07-2/3/7/8/9/12/14/17/20）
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
import { canBlock } from "../../shared/block"
import { effectiveCost } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { currentLevel } from "../../shared/rules/level"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"
import { COST_PAYMENT, settleDerived } from "../../server/src/logic/derivedSettle"

// 対象10枚
const DOBERMON = "CB07-014" // ドーベルモン
const MEPHISMON = "CB07-016" // メフィスモン
const MARINE_ANGEMON = "CB07-042" // マリンエンジェモン
const ADR01_JURI = "CB07-044" // デ・リーパーADR-01 ジュリ
const REAPER = "CB07-046" // リーパー
const MOTHER_DREAPER = "CB07-047" // マザー デ・リーパー
const BEHEMOTH = "CB07-051" // ベヒーモス
const DARKNESS_CLAW = "CB07-059" // ダークネスクロウ
const BEELZEMON = "CB07-X02" // ベルゼブモン
const JUSTIMON = "CB07-X05" // ジャスティモン

// 補助カード
const IMPMON = "CB07-010" // 紫・成長期 コスト3
const GULFMON = "CB07-018" // 紫・究極体 《煌臨：紫＆完全体》
const APOCALYMON = "CB02-059" // アポカリモン
const PURPLE_ARMOR = "BS03-043" // 白・【装甲：赤/紫】
const VANILLA = "BS01-002" // 赤・コスト1・BP1000
const COST4_SP = "BS01-011" // 赤・コスト4・BP4000
const NEXUS = "CB07-054" // ネクサス（デジタルモンスターカードゲーム）
const POISON_SHOOT = "BS01-129" // 紫マジック（相手のスピリット1体のコア1個をリザーブへ）
const DRAW_MAGIC = "BS01-117" // 赤マジック（2ドロー）

function createGame() {
    const s = rawCreateGame("g2095", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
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
        o.includes("戻さない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `断りが通ること: ${err}`)
    } else {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
        assert(err === null, `スキップが通ること: ${err}`)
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

function passAllFlash(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.isFlashTiming && guard < 10) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパスが通ること: ${err}`)
        guard++
    }
}

// ===== 1. CB07-014 ドーベルモン（FCB07-2：handActivated.oncePerTurnByName + 超進化）=====
{
    const state = createGame()
    enableSoulCore(state)
    const meph = inst(MEPHISMON, 2) // 紫・完全体（煌臨先）
    const atk = inst(VANILLA, 1)
    state.players.p1.field.spirits.push(meph, atk)
    state.players.p1.hand = [DOBERMON, DOBERMON, GULFMON]
    state.players.p1.reserve = 10

    // 非動作（条件外：メインステップではアクセル不可）
    const mainOpts = handUsageOptions(state, "p1", 0)
    assert(
        !mainOpts.some((o) => o.kind === "handAbility" && o.usable),
        "CB07-014: メインステップでは【アクセル】を使用できないこと",
    )

    // 自分のアタックステップへ進めてフラッシュタイミングを作る
    toAttackPhase(state)
    const atkErr = handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(atkErr === null, `アタック宣言が通ること: ${atkErr}`)
    yieldFlashTo(state, "p1")

    // 動作：1回目の【アクセル】が使用可能で、ソウルコアを置いたものとして《煌臨》でき、手元に置かれる
    const atkOpts = handUsageOptions(state, "p1", 0)
    assert(
        atkOpts.some((o) => o.kind === "handAbility" && o.usable),
        "CB07-014: 自分のアタックステップで【アクセル】が使用可能であること",
    )
    const useErr = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-014-e1" })
    assert(useErr === null, `CB07-014 1回目の【アクセル】が通ること: ${useErr}`)
    resolveAll(state)
    assert(
        state.players.p1.field.spirits.some((s) => s.cardId === GULFMON),
        `CB07-014: 【アクセル】で手札の究極体ガルフモンを《煌臨》できたこと (log=${JSON.stringify(state.log.slice(-5))})`,
    )
    assert(
        state.players.p1.tegamoto.includes(DOBERMON),
        "CB07-014: 【アクセル】発揮後、手元に置かれたこと",
    )

    // 非動作（FCB07-2：同名ターン1回制限で2枚目は UI・サーバーとも拒否）
    yieldFlashTo(state, "p1")
    const secondIdx = state.players.p1.hand.indexOf(DOBERMON)
    assert(secondIdx >= 0, "2枚目のドーベルモンが手札に残っていること")
    const secondOpts = handUsageOptions(state, "p1", secondIdx)
    const secondHandAbility = secondOpts.find((o) => o.kind === "handAbility")
    assert(
        secondHandAbility !== undefined && !secondHandAbility.usable,
        "CB07-014: 同名ターン1回のため2枚目の【アクセル】が UI 側で使用不可になること",
    )
    const secondErr = handleAction(state, "p1", {
        type: "useHandAbility",
        handIndex: secondIdx,
        effectId: "CB07-014-e1",
    })
    assert(secondErr !== null, "CB07-014: 同名ターン1回のため2枚目の【アクセル】がサーバー側でも拒否されること")

    // 次の自分のターンには再び使えること（endTurn でターン終了リセットを通す）
    state.battle = null
    state.isFlashTiming = false
    endTurn(state)
    endTurn(state)
    toAttackPhase(state)
    state.players.p1.reserve = 10
    assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "次ターンのアタック宣言が通ること")
    yieldFlashTo(state, "p1")
    const nextTurnOpts = handUsageOptions(state, "p1", state.players.p1.hand.indexOf(DOBERMON))
    assert(
        nextTurnOpts.some((o) => o.kind === "handAbility" && o.usable),
        "CB07-014: 次の自分のターンには再び【アクセル】が使用可能になること",
    )

    // e2: Lv2【超進化：紫】
    const s2 = createGame()
    const dober = inst(DOBERMON, 3) // Lv2
    s2.players.p1.field.spirits.push(dober)
    s2.players.p1.hand = [MEPHISMON]
    toAttackPhase(s2)
    const e2Atk = handleAction(s2, "p1", { type: "attack", instanceId: dober.instanceId })
    assert(e2Atk === null, `CB07-014 Lv2アタックが通ること: ${e2Atk}`)
    resolveAll(s2)
    assert(s2.players.p1.hand.includes(DOBERMON), "CB07-014 e2: ドーベルモンが手札に戻ったこと")
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === MEPHISMON), "CB07-014 e2: 完全体のメフィスモンが無償召喚されたこと")
}

// ===== 2. CB07-016 メフィスモン（FCB07-3：条件付きボイド送り + Q13447 1コアブロック不可）=====
{
    // e1: 召喚時（疲労状態の相手スピリット1体破壊）
    const s1 = createGame()
    const restedOpp = inst(VANILLA, 1)
    restedOpp.isRested = true
    s1.players.p2.field.spirits.push(restedOpp)
    s1.players.p1.hand = [MEPHISMON]
    s1.players.p1.reserve = 10
    const sumErr = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sumErr === null, `CB07-016 召喚が通ること: ${sumErr}`)
    resolveAll(s1)
    assert(s1.players.p2.field.spirits.length === 0, "CB07-016 e1: 疲労状態の相手スピリットを破壊したこと")

    // e2 / e3: 通常時（トラッシュにアポカリモン無し）→ トラッシュ送り + Q13447 1コアブロック不可
    const s2 = createGame()
    const meph = inst(MEPHISMON, 3) // Lv2
    const p1Atk = inst(VANILLA, 2)
    const p2OneCore = inst(VANILLA, 1) // 1コア（Q13447 でブロック不可）
    const p2TwoCores = inst(COST4_SP, 2) // 2コア（ブロック可・1コアトラッシュへ）
    s2.players.p1.field.spirits.push(meph, p1Atk)
    s2.players.p2.field.spirits.push(p2OneCore, p2TwoCores)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: p1Atk.instanceId }) === null, "p1アタック成功")
    passAllFlash(s2)

    // Q13447: 1コアしかないスピリットはブロック不可（UI canBlock とサーバー validateBlock が同じ判定）
    assert(canBlock(s2, "p2", p2OneCore, "p1", p1Atk) !== null, "CB07-016 Q13447: 1コアの相手スピリットは canBlock が拒否理由を返すこと")
    const badBlk = handleAction(s2, "p2", { type: "block", instanceId: p2OneCore.instanceId })
    assert(badBlk !== null, "CB07-016 Q13447: 1コアの相手スピリットはブロック宣言が拒否されること")

    // 2コアのスピリットはブロックでき、1コアがトラッシュへ置かれる
    assert(canBlock(s2, "p2", p2TwoCores, "p1", p1Atk) === null, "CB07-016: 2コアの相手スピリットは canBlock が null を返すこと")
    const trashBefore = s2.players.p2.trashCores
    const okBlk = handleAction(s2, "p2", { type: "block", instanceId: p2TwoCores.instanceId })
    assert(okBlk === null, `CB07-016: 2コアスピリットのブロックが通ること: ${okBlk}`)
    assert(p2TwoCores.cores === 1, "CB07-016: ブロック代償でコアが1個減ったこと")
    assert(s2.players.p2.trashCores === trashBefore + 1, "CB07-016: アポカリモン無しではトラッシュに1個置かれること")

    // e2 / e3: トラッシュにアポカリモンあり → ソウルコア以外のコアはボイド送り
    const s3 = createGame()
    const meph3 = inst(MEPHISMON, 3) // Lv2
    const p2Atk = inst(COST4_SP, 2)
    s3.players.p1.field.spirits.push(meph3)
    s3.players.p1.trashCards.push(APOCALYMON)
    s3.players.p2.field.spirits.push(p2Atk)
    s3.turnPlayer = "p2"
    toAttackPhase(s3)
    const p2TrashBefore = s3.players.p2.trashCores
    const atk3 = handleAction(s3, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    assert(atk3 === null, `CB07-016 アポカリモンあり: 相手2コアスピリットのアタックが通ること: ${atk3}`)
    assert(p2Atk.cores === 1, "CB07-016: アタック代償でコアが1個減ったこと")
    assert(s3.players.p2.trashCores === p2TrashBefore, "CB07-016 FCB07-3: アポカリモンありでは通常コアはトラッシュではなくボイドへ送られること")

    // ブロック側もアポカリモンありでボイド送りになること
    const s4 = createGame()
    const meph4 = inst(MEPHISMON, 3) // Lv2
    const p1Atk4 = inst(VANILLA, 2)
    const p2Blk4 = inst(COST4_SP, 2)
    s4.players.p1.field.spirits.push(meph4, p1Atk4)
    s4.players.p1.trashCards.push(APOCALYMON)
    s4.players.p2.field.spirits.push(p2Blk4)
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: p1Atk4.instanceId }) === null, "s4アタック成功")
    passAllFlash(s4)
    const p2TrashBefore4 = s4.players.p2.trashCores
    assert(handleAction(s4, "p2", { type: "block", instanceId: p2Blk4.instanceId }) === null, "s4ブロック成功")
    assert(p2Blk4.cores === 1, "CB07-016 ブロック代償でコアが1個減ったこと")
    assert(s4.players.p2.trashCores === p2TrashBefore4, "CB07-016 FCB07-3: ブロック代償もアポカリモンありでボイド送りになること")

    // 非動作（Lv1 ではアタック/ブロック代償は掛からない）
    const s5 = createGame()
    const mephLv1 = inst(MEPHISMON, 1) // Lv1
    const p2One = inst(VANILLA, 1)
    s5.players.p1.field.spirits.push(mephLv1)
    s5.players.p2.field.spirits.push(p2One)
    s5.turnPlayer = "p2"
    toAttackPhase(s5)
    assert(handleAction(s5, "p2", { type: "attack", instanceId: p2One.instanceId }) === null, "CB07-016 Lv1: 1コアスピリットが代償無しでアタックできること")
    assert(p2One.cores === 1, "CB07-016 Lv1: コアが減っていないこと")
}

// ===== 3. CB07-042 マリンエンジェモン（FCB07-7：costIgnoringBraves + burstSetImmunity + トラッシュ配置）=====
{
    // e1: burstSetImmunity（成長期/究極体がトラッシュにある間は相手効果を受けない）
    const s1 = createGame()
    s1.players.p1.burst = MARINE_ANGEMON
    s1.players.p1.trashCards.push(IMPMON) // 成長期
    resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s1.players.p1.burst !== null, "CB07-042 e1: トラッシュに成長期がある間、セット中のバーストが相手の効果で破棄されないこと")

    // 非動作：トラッシュから成長期を除けば破棄される
    s1.players.p1.trashCards = []
    resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s1.players.p1.burst === null, "CB07-042 e1: 条件を満たさないときは破棄されること")

    // e2: ライフ減少後バースト → ブレイヴ無視コスト9以下はライフ減らない、コスト10は減る
    const s2 = createGame()
    s2.players.p1.burst = MARINE_ANGEMON
    s2.players.p1.life = 5
    const firstAtk = inst(VANILLA, 1)
    const braveHost = inst(MEPHISMON, 2) // コスト6（ブレイヴ合体で合計11だがブレイヴ無視で6 <= 9）
    const braveCard = inst(BEHEMOTH, 1) // コスト5ブレイヴ（メインステップで合体）
    const cost10Atk = inst(MOTHER_DREAPER, 2) // コスト10（> 9）
    s2.players.p2.field.spirits.push(firstAtk, braveHost, braveCard, cost10Atk)
    s2.turnPlayer = "p2"
    assert(
        handleAction(s2, "p2", {
            type: "combineBrave",
            braveInstanceId: braveCard.instanceId,
            hostInstanceId: braveHost.instanceId,
        }) === null,
        "ベヒーモスをメフィスモンに合体させること",
    )
    toAttackPhase(s2)

    // 1回目のアタックでライフ減少 → マリンエンジェモン発動・召喚
    assert(handleAction(s2, "p2", { type: "attack", instanceId: firstAtk.instanceId }) === null, "1回目アタック")
    passAllFlash(s2)
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    resolveAll(s2)
    assert(s2.players.p1.life === 4, "1回目アタックでライフが4になったこと")
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === MARINE_ANGEMON), "CB07-042 e2: バースト発揮後に無償召喚されたこと")

    // 2回目：合体して合計コスト11だがブレイヴ無視コスト6（<= 9）のアタックではライフが減らない
    assert(handleAction(s2, "p2", { type: "attack", instanceId: braveHost.instanceId }) === null, "合体スピリットアタック")
    resolveAll(s2)
    passAllFlash(s2)
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "ブロックせず受ける2")
    resolveAll(s2)
    assert(s2.players.p1.life === 4, "CB07-042 FCB07-7: ブレイヴのコストを無視してコスト9以下なのでライフが減らないこと")

    // 3回目：コスト10（> 9）のアタックではライフが減る
    assert(handleAction(s2, "p2", { type: "attack", instanceId: cost10Atk.instanceId }) === null, "コスト10アタック")
    passAllFlash(s2)
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "ブロックせず受ける3")
    resolveAll(s2)
    assert(s2.players.p1.life === 3, "CB07-042: コスト10のスピリットのアタックではライフが減ること")

    // e3: Lv2-3 アタック時（トラッシュからネクサス1枚無償配置）
    const s3 = createGame()
    const marine = inst(MARINE_ANGEMON, 2) // Lv2
    s3.players.p1.field.spirits.push(marine)
    s3.players.p1.trashCards.push(NEXUS)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: marine.instanceId }) === null, "マリンエンジェモンアタック")
    resolveAll(s3)
    assert(s3.players.p1.field.nexuses.some((n) => n.cardId === NEXUS), "CB07-042 e3: トラッシュからネクサスを無償配置したこと")
}

// ===== 4. CB07-044 デ・リーパーADR-01 ジュリ（sourceFamily耐性 + FCB07-8 デッキ破棄誘発）=====
{
    // e1: 系統「成長期/成熟期/完全体/究極体」を持つ相手のスピリットの効果を受けない
    const s1 = createGame()
    const juri = inst(ADR01_JURI, 1)
    juri.isRested = true
    s1.players.p1.field.spirits.push(juri)
    s1.players.p2.hand = [MEPHISMON] // 完全体スピリット
    s1.players.p2.reserve = 10
    s1.turnPlayer = "p2"
    assert(handleAction(s1, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手メフィスモン召喚")
    resolveAll(s1)
    assert(s1.players.p1.field.spirits.some((s) => s.instanceId === juri.instanceId), "CB07-044 e1: 完全体スピリットの効果を受けず残ること")

    // 非動作：対象外系統（非デジモン系統スピリット）の効果は受ける
    const nonDigimonSrc = inst(VANILLA, 1)
    s1.players.p2.field.spirits.push(nonDigimonSrc)
    resolveAction(s1, "p2", nonDigimonSrc, { type: "destroy", count: 1, filter: { rested: true } })
    resolveAll(s1)
    assert(!s1.players.p1.field.spirits.some((s) => s.instanceId === juri.instanceId), "CB07-044 e1: 対象外系統のスピリット効果では破壊されること")

    // e2 / e3: リーパーのデッキ破棄でスピリット破棄 → 2ドロー1破棄
    const s2 = createGame()
    const juriLv3 = inst(ADR01_JURI, 10) // Lv3
    s2.players.p1.field.spirits.push(juriLv3)
    s2.players.p1.hand = []
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    s2.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: juriLv3.instanceId }) === null, "ジュリLv3アタック")
    resolveAll(s2)
    assert(s2.players.p2.deck.length === 1, "CB07-044 e3: 相手デッキを5枚破棄したこと")
    assert(s2.players.p1.hand.length === 1, "CB07-044 e2: 2ドロー後に1枚破棄して手札1枚になったこと")
    assert(s2.players.p1.trashCards.length === 1, "CB07-044 e2: 手札1枚がトラッシュに破棄されたこと")

    // 非動作（FCB07-8）：名前に「リーパー」を含まないスピリットからのデッキ破棄では誘発しない
    const s3 = createGame()
    const juriLv2 = inst(ADR01_JURI, 2) // Lv2
    const otherSp = inst(VANILLA, 1)
    s3.players.p1.field.spirits.push(juriLv2, otherSp)
    s3.players.p1.hand = []
    s3.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    resolveAction(s3, "p1", otherSp, { type: "discard", from: "deck", side: "opponent", count: 2 })
    resolveAll(s3)
    assert(s3.players.p1.hand.length === 0, "CB07-044 e2: リーパー以外のスピリットによるデッキ破棄では誘発しないこと")
}

// ===== 5. CB07-046 リーパー（FCB07-8：lastDeckMill 順序修正 + 3枝同時評価）=====
{
    const s1 = createGame()
    const reaper = inst(REAPER, 3) // Lv2
    const oppSp1 = inst(COST4_SP, 1)
    const oppSp2 = inst(COST4_SP, 1)
    const oppSp3 = inst(COST4_SP, 1)
    const oppSp4 = inst(COST4_SP, 1)
    s1.players.p1.field.spirits.push(reaper)
    s1.players.p2.field.spirits.push(oppSp1, oppSp2, oppSp3, oppSp4)
    // 相手デッキ上8枚にスピリット・ネクサス・マジックをすべて含める
    s1.players.p2.deck = [VANILLA, VANILLA, NEXUS, DRAW_MAGIC, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const coresBefore = reaper.cores
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: reaper.instanceId }) === null, "リーパーアタック")
    resolveAll(s1)
    assert(s1.players.p2.deck.length === 2, "CB07-046 e1: 相手デッキを8枚破棄したこと")
    assert(reaper.cores === coresBefore + 2, "CB07-046 e2: スピリット破棄枝でボイドからコア+2されたこと")
    assert(s1.players.p2.field.spirits.length === 3, "CB07-046 e2: マジック破棄枝でコスト8以下1体を破壊したこと")
    const restedCount = s1.players.p2.field.spirits.filter((s) => s.isRested).length
    assert(restedCount >= 2, "CB07-046 e2: ネクサス破棄枝で相手スピリットを疲労させたこと")

    // 非動作（スピリットのみ破棄時はコア+2のみ・疲労も破壊も起きない）
    const s2 = createGame()
    const reaper2 = inst(REAPER, 3) // Lv2
    const opp2 = inst(COST4_SP, 1)
    s2.players.p1.field.spirits.push(reaper2)
    s2.players.p2.field.spirits.push(opp2)
    s2.players.p2.deck = Array(10).fill(VANILLA)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: reaper2.instanceId }) === null, "リーパーアタック2")
    resolveAll(s2)
    assert(reaper2.cores === 5, "CB07-046 e2: スピリットのみの破棄でもコア+2は発火すること")
    assert(!opp2.isRested && s2.players.p2.field.spirits.length === 1, "CB07-046 e2: ネクサス/ブレイヴ/マジックが無ければ疲労も破壊も起きないこと")
}

// ===== 6. CB07-047 マザー デ・リーパー（FCB07-9 deckCount + ブロック時 + noBpCompareDestroy + levelAs）=====
{
    // e1: FCB07-9 相手のデッキが20枚以下の間、手札にあるこのカードをコスト1にする
    const s1 = createGame()
    const card = getCard(MOTHER_DREAPER)
    s1.players.p1.hand = [MOTHER_DREAPER]
    s1.players.p2.deck = Array(21).fill(VANILLA)
    assert(effectiveCost(s1, "p1", card) === 10, "CB07-047 FCB07-9: 相手デッキ21枚ではコスト10のまま")
    s1.players.p2.deck = Array(20).fill(VANILLA)
    assert(effectiveCost(s1, "p1", card) === 1, "CB07-047 FCB07-9: 相手デッキ20枚以下でコスト1になること")
    // 軽減シンボルがあれば1からさらに軽減されて0になる
    s1.players.p1.field.spirits.push(inst(ADR01_JURI, 1)) // 青シンボル1
    assert(effectiveCost(s1, "p1", card) === 0, "CB07-047 FCB07-9: コスト1から青軽減1で0コストになること")

    // e2 / e3 / e4: ブロック時（お互い1枚破棄→リーパー召喚）+ BP比べ破壊耐性 + 最高Lv扱い
    const s2 = createGame()
    const mother = inst(MOTHER_DREAPER, 3) // Lv2
    const juri = inst(ADR01_JURI, 1) // 本来Lv1(BP5000)、アタックステップ中はLv3(BP17000)扱い
    const bigBlocker = inst(MOTHER_DREAPER, 5) // 相手Lv3(BP20000) > 17000
    s2.players.p1.field.spirits.push(mother, juri)
    s2.players.p1.trashCards.push(REAPER) // コスト7（<=9）のリーパー
    s2.players.p1.reserve = 5
    s2.players.p2.field.spirits.push(bigBlocker)

    // メインステップではジュリは Lv1
    refreshLevelAsOverrides(s2)
    assert(currentLevel(juri).level === 1, "CB07-047 e4: メインステップでは通常通りLv1であること")

    toAttackPhase(s2)
    refreshLevelAsOverrides(s2)
    assert(currentLevel(juri).level === 3, "CB07-047 e4: アタックステップ中はリーパーが最高Lv(Lv3)として扱われること")

    assert(handleAction(s2, "p1", { type: "attack", instanceId: juri.instanceId }) === null, "ジュリアタック")
    resolveAll(s2)
    passAllFlash(s2)
    // ジュリ自身のアタック時（Lv3）ドロー処理が終わってからブロック直前のデッキ枚数を測る
    const p1DeckBefore = s2.players.p1.deck.length
    const p2DeckBefore = s2.players.p2.deck.length
    assert(handleAction(s2, "p2", { type: "block", instanceId: bigBlocker.instanceId }) === null, "相手BP20000でブロック")
    resolveAll(s2)
    // お互い1枚破棄した際、相手デッキ破棄でジュリe2（2ドロー1破棄）も誘発するため、自分デッキは合計3枚減る
    assert(s2.players.p1.deck.length === p1DeckBefore - 3, "CB07-047 e2: ブロック時にお互いデッキ1枚破棄＋ジュリe2の2ドローで自分デッキが3枚減ったこと")
    assert(s2.players.p2.deck.length <= p2DeckBefore - 1, "CB07-047 e2: ブロック時にお互いデッキ1枚破棄（相手）")
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === REAPER), "CB07-047 e2: トラッシュのコスト9以下リーパーを1コストで召喚できたこと")
    // バトル解決（BP17000 vs BP20000）→ BP比べで破壊されない
    passAllFlash(s2)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.instanceId === juri.instanceId), "CB07-047 e3: BP比べで負けてもリーパーは破壊されないこと")
    // 効果による破壊は防がないこと
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 })
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.length < 3, "CB07-047 e3: 効果による破壊までは防がないこと")
}

// ===== 7. CB07-051 ベヒーモス（FCB07-12：ownSpiritSwappedIn + 共有oncePerTurnByName + mustAttack + 合体中ブロック代償）=====
{
    // e1 + e2 + Q21010: 召喚と入れ替えの両方でトラッシュから無償召喚でき、同名ターン1回を共有
    const s1 = createGame()
    s1.players.p1.trashCards = [BEHEMOTH, BEHEMOTH]
    s1.players.p1.hand = [BEELZEMON, MEPHISMON]
    s1.players.p1.reserve = 20

    // 非動作（完全体・非究極体の召喚では誘発しない）
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 1, cores: 1 }) === null, "メフィスモン召喚")
    resolveAll(s1)
    assert(!s1.players.p1.field.spirits.some((s) => s.cardId === BEHEMOTH), "CB07-051 e1: 完全体の召喚ではベヒーモスは誘発しないこと")

    // 動作（紫1色・究極体 ベルゼブモン召喚で対話確認→召喚）
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ベルゼブモン召喚")
    assert(s1.pendingChoice !== null, "CB07-051 e1: 紫1色・究極体の召喚でベヒーモス召喚確認が立つこと")
    resolveAll(s1)
    assert(
        s1.players.p1.field.spirits.some((s) => s.cardId === BEHEMOTH) || s1.players.p1.field.combinedBraves.some((b) => b.cardId === BEHEMOTH),
        "CB07-051 e1: ベヒーモスがトラッシュから無償召喚（合体含む）されたこと",
    )

    // 非動作（Q21010：同じターンに2枚目がトラッシュにあっても、入れ替えで再誘発しない）
    const hostForSwap = s1.players.p1.field.spirits.find((s) => s.cardId === MEPHISMON)!
    s1.players.p1.hand.push(BEELZEMON)
    swapCardWithFieldSpirit(s1, "p1", BEELZEMON, hostForSwap, "keep", "hand", "hand")
    settleDerived(s1, COST_PAYMENT)
    assert(s1.pendingChoice === null, "CB07-051 Q21010: 召喚と入れ替えで同名ターン1回を共有し、2回目は誘発しないこと")

    // 動作（FCB07-12：入れ替え側が先なら、紫1色・究極体との入れ替えでトラッシュから無償召喚）
    const s2 = createGame()
    const swapTarget = inst(MEPHISMON, 2)
    s2.players.p1.field.spirits.push(swapTarget)
    s2.players.p1.hand = [BEELZEMON]
    s2.players.p1.trashCards = [BEHEMOTH]
    swapCardWithFieldSpirit(s2, "p1", BEELZEMON, swapTarget, "keep", "hand", "hand")
    settleDerived(s2, COST_PAYMENT)
    assert(s2.pendingChoice !== null, "CB07-051 FCB07-12: 紫1色・究極体との入れ替えでベヒーモス召喚確認が立つこと")
    resolveAll(s2)
    assert(
        s2.players.p1.field.spirits.some((s) => s.cardId === BEHEMOTH) || s2.players.p1.field.combinedBraves.some((b) => b.cardId === BEHEMOTH),
        "CB07-051 FCB07-12: 入れ替え誘発でトラッシュから無償召喚（合体含む）されたこと",
    )

    // e3: Lv1 スピリット状態は可能なら必ずアタックする（mustAttack）
    const s3 = createGame()
    const beheSpirit = inst(BEHEMOTH, 1)
    s3.players.p1.field.spirits.push(beheSpirit)
    toAttackPhase(s3)
    const endErr = handleAction(s3, "p1", { type: "endTurn" })
    assert(endErr !== null, "CB07-051 e3: スピリット状態のベヒーモスが未アタックのままアタックステップを終了できないこと")

    // e4: 【合体中】アタック時（相手スピリット1体破壊しなければブロックできない）
    const s4 = createGame()
    const host = inst(BEELZEMON, 2)
    const behe = inst(BEHEMOTH, 1)
    const oppBlk = inst(COST4_SP, 3)
    const oppSac = inst(VANILLA, 3)
    s4.players.p1.field.spirits.push(host, behe)
    s4.players.p2.field.spirits.push(oppBlk, oppSac)
    assert(
        handleAction(s4, "p1", {
            type: "combineBrave",
            braveInstanceId: behe.instanceId,
            hostInstanceId: host.instanceId,
        }) === null,
        "ベヒーモスをベルゼブモンに合体させること",
    )
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体ベルゼブモンアタック")
    resolveAll(s4)
    passAllFlash(s4)
    assert(handleAction(s4, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "相手ブロック（自スピリット1体破壊代償）")
    resolveAll(s4)
    assert(s4.players.p2.field.spirits.length === 1, "CB07-051 e4: ブロック代償で相手スピリット1体が破壊されたこと")
}

// ===== 8. CB07-059 ダークネスクロウ（FCB07-14：条件付き無色マジック + コスト3化）=====
{
    const s1 = createGame()
    const beelze = inst(BEELZEMON, 1) // 紫・究極体
    const armored = inst(PURPLE_ARMOR, 1) // 【装甲：赤/紫】
    armored.isRested = true
    s1.players.p1.field.spirits.push(beelze)
    s1.players.p2.field.spirits.push(armored)
    s1.players.p1.hand = [DARKNESS_CLAW]
    s1.players.p1.reserve = 10

    // e1: 非アタック時はコスト5（紫軽減1で4）
    assert(effectiveCost(s1, "p1", getCard(DARKNESS_CLAW)) === 4, "CB07-059 e1: 非アタック時はコスト5-軽減1=4")

    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: beelze.instanceId }) === null, "ベルゼブモンアタック")
    if (s1.pendingChoice !== null) declineChoice(s1)
    // e1: 紫の究極体がアタック中はコスト3（紫軽減1で2）
    assert(effectiveCost(s1, "p1", getCard(DARKNESS_CLAW)) === 2, "CB07-059 e1: 紫・究極体アタック中はコスト3-軽減1=2になること")

    // e2 FCB07-14: 紫・究極体がいるので無色扱いとなり、【装甲：紫】を貫通して破壊できる
    yieldFlashTo(s1, "p1")
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "CB07-059 フラッシュ使用")
    resolveAll(s1)
    assert(s1.players.p2.field.spirits.length === 0, "CB07-059 FCB07-14: 紫・究極体がいれば無色扱いとなり【装甲：紫】持ちを破壊できること")

    // 非動作（FCB07-14）：紫・究極体がいないときは紫のままなので【装甲：紫】持ちを対象にできず使用不可
    const s2 = createGame()
    const atk2 = inst(VANILLA, 1)
    const armored2 = inst(PURPLE_ARMOR, 1)
    armored2.isRested = true
    s2.players.p1.field.spirits.push(atk2)
    s2.players.p2.field.spirits.push(armored2)
    s2.players.p1.hand = [DARKNESS_CLAW]
    s2.players.p1.reserve = 10
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "バニラアタック")
    yieldFlashTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "CB07-059 FCB07-14: 紫・究極体がいないときは紫のままなので【装甲：紫】持ちのみでは使用不可であること")
    assert(s2.players.p2.field.spirits.length === 1, "CB07-059 FCB07-14: 紫・究極体がいないときは【装甲：紫】持ちが破壊されないこと")
}

// ===== 9. CB07-X02 ベルゼブモン（FCB07-17：coreReturnBonus selfOnly + amountCounter + phaseTurn）=====
{
    // e1: コスト3以下の自分の紫スピリット破壊時に手札から1コスト召喚
    const s1 = createGame()
    const imp = inst(IMPMON, 1) // コスト3紫
    s1.players.p1.field.spirits.push(imp)
    s1.players.p1.hand = [BEELZEMON]
    s1.players.p1.reserve = 5
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 })
    resolveAll(s1)
    assert(s1.players.p1.field.spirits.some((s) => s.cardId === BEELZEMON), "CB07-X02 e1: コスト3以下紫スピリット破壊時に1コスト召喚できたこと")

    // e2b + e3 (FCB07-17): アタックステップ中、Lv2ベルゼブモン自身のコア除去だけトラッシュのデジモン枚数分+1
    const s2 = createGame()
    const beelze = inst(BEELZEMON, 3) // Lv2
    const oppSp = inst(COST4_SP, 4) // コア4個
    s2.players.p1.field.spirits.push(beelze)
    s2.players.p1.trashCards = [IMPMON, DOBERMON, VANILLA] // 成長期 + 成熟期 = 2枚（VANILLAは対象外）
    s2.players.p1.hand = []
    s2.players.p1.deck = [VANILLA, VANILLA]
    s2.players.p2.field.spirits.push(oppSp)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: beelze.instanceId }) === null, "ベルゼブモンLv2アタック")
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.length === 0, "CB07-X02 FCB07-17: 2 + トラッシュ2枚 = 4個除去で4コアスピリットが消滅したこと")
    assert(s2.players.p1.hand.length === 1, "CB07-X02 e2b: 消滅させたので1枚ドローしたこと")

    // 非動作（FCB07-17 selfOnly）：他の効果（ポイズンシュート）には +2 が乗らない
    const s3 = createGame()
    const beelze3 = inst(BEELZEMON, 3) // Lv2
    const oppSp3 = inst(COST4_SP, 3)
    s3.players.p1.field.spirits.push(beelze3)
    s3.players.p1.trashCards = [IMPMON, DOBERMON]
    s3.players.p1.hand = [POISON_SHOOT]
    s3.players.p1.reserve = 5
    s3.players.p2.field.spirits.push(oppSp3)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: beelze3.instanceId }) === null, "アタック3")
    if (s3.pendingChoice !== null) declineChoice(s3) // ベルゼブモン自身の効果は断る
    yieldFlashTo(s3, "p1")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ポイズンシュート使用")
    assert(s3.pendingChoice?.kind === "target", "ポイズンシュートの対象選択が立つこと")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: oppSp3.instanceId }) === null, "相手スピリットを選択")
    resolveAll(s3)
    assert(oppSp3.cores === 2, "CB07-X02 FCB07-17 selfOnly: 他の効果には加算されず1個だけ除去されること")

    // 非動作（phaseTurn）：メインステップ中の召喚時（e2a）には +2 が乗らない
    const s4 = createGame()
    const oppSp4 = inst(COST4_SP, 3)
    s4.players.p1.hand = [BEELZEMON]
    s4.players.p1.trashCards = [IMPMON, DOBERMON]
    s4.players.p1.reserve = 10
    s4.players.p2.field.spirits.push(oppSp4)
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "メインステップ召喚")
    resolveAll(s4)
    assert(oppSp4.cores === 1, "CB07-X02 e2a/e3: メインステップでは加算されず2個だけ除去されること")
}

// ===== 10. CB07-X05 ジャスティモン（FCB07-20：redirectUsedMagic summonInstead require+pay + 共有ターン1回回復）=====
{
    // e1 動作：自分のアタックステップ + 完全体あり + 1コアあり → 戻してコスト分デッキ破棄 + 1コスト召喚
    const s1 = createGame()
    const meph = inst(MEPHISMON, 2) // 完全体
    const oppCost4 = inst(DOBERMON, 1) // コスト4
    s1.players.p1.field.spirits.push(meph)
    s1.players.p1.hand = [JUSTIMON]
    s1.players.p1.reserve = 10
    s1.players.p2.field.spirits.push(oppCost4)
    s1.players.p2.deck = Array(10).fill(VANILLA)
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: meph.instanceId }) === null, "メフィスモンアタック")
    yieldFlashTo(s1, "p1")
    const resBefore = s1.players.p1.reserve
    assert(
        handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X05-e1" }) === null,
        "CB07-X05 【アクセル】使用",
    )
    resolveAll(s1)
    assert(s1.players.p2.field.spirits.length === 0, "CB07-X05 e1: 相手スピリットをデッキ下に戻したこと")
    // デッキ10枚 + 戻した1枚 - 4枚破棄 = 7枚
    assert(s1.players.p2.deck.length === 7, "CB07-X05 e1: 自分のアタックステップで戻したコスト4ぶん4枚破棄したこと")
    assert(s1.players.p1.field.spirits.some((s) => s.cardId === JUSTIMON), "CB07-X05 FCB07-20: 手元に置かずに1コスト支払って召喚できたこと")
    assert(!s1.players.p1.tegamoto.includes(JUSTIMON), "CB07-X05 FCB07-20: 召喚を選んだので手元には置かれないこと")
    assert(s1.players.p1.reserve < resBefore - 6, "CB07-X05 FCB07-20: アクセルコストに加えて召喚の1コストが支払われたこと")

    // e1 非動作（完全体/究極体なし → 手元に置かれる）
    const s2 = createGame()
    const atk2 = inst(VANILLA, 1)
    const opp2 = inst(COST4_SP, 1)
    s2.players.p1.field.spirits.push(atk2)
    s2.players.p1.hand = [JUSTIMON]
    s2.players.p1.reserve = 10
    s2.players.p2.field.spirits.push(opp2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック2")
    yieldFlashTo(s2, "p1")
    assert(
        handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X05-e1" }) === null,
        "CB07-X05 【アクセル】使用2",
    )
    resolveAll(s2)
    assert(s2.players.p1.tegamoto.includes(JUSTIMON), "CB07-X05 FCB07-20: 完全体/究極体がいなければ召喚せず手元に置かれること")
    assert(!s2.players.p1.field.spirits.some((s) => s.cardId === JUSTIMON), "CB07-X05 FCB07-20: 場には召喚されないこと")

    // e2a / e2b: Lv2-3 アタック/ブロック時 ターンに1回回復
    const s3 = createGame()
    const justi = inst(JUSTIMON, 2) // Lv2
    s3.players.p1.field.spirits.push(justi)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: justi.instanceId }) === null, "ジャスティモン1回目アタック")
    resolveAll(s3)
    assert(!justi.isRested, "CB07-X05 e2a: 1回目のアタック時に回復すること")
    passAllFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    resolveAll(s3)
    // 同じターン2回目のアタック時は回復しない
    assert(handleAction(s3, "p1", { type: "attack", instanceId: justi.instanceId }) === null, "ジャスティモン2回目アタック")
    resolveAll(s3)
    assert(justi.isRested, "CB07-X05 e2a: 同じターン2回目のアタック時は回復しないこと")

    // 相手ターンにブロック時回復（e2b）
    const s4 = createGame()
    const justi4 = inst(JUSTIMON, 2) // Lv2
    const oppAtk4 = inst(VANILLA, 1)
    s4.players.p1.field.spirits.push(justi4)
    s4.players.p2.field.spirits.push(oppAtk4)
    s4.turnPlayer = "p2"
    toAttackPhase(s4)
    assert(handleAction(s4, "p2", { type: "attack", instanceId: oppAtk4.instanceId }) === null, "相手アタック")
    passAllFlash(s4)
    assert(handleAction(s4, "p1", { type: "block", instanceId: justi4.instanceId }) === null, "ジャスティモンブロック")
    resolveAll(s4)
    assert(!justi4.isRested, "CB07-X05 e2b: ブロック時に回復すること")
}

console.log("part2095 OK")
