// smoke パート2106（PROMO18-u03：プロモ10枚 + FP18-1/4/9/12/13/15/16/19/20）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    enableSoulCore,
    handleAction,
    resolveAction,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { endTurn, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { canCombineBraveCount } from "../../shared/summon"
import { effectiveBp } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"
import { separateBravesOverLimit } from "../../server/src/logic/braveConditionGate"
import { doKourinByMode } from "../../server/src/logic/keywords/kourin"

const VANILLA = "BS01-002" // 赤・コスト1・BP1000
const COST7_SP = "P18-08" // 赤・コスト7・バースト（ライフ減少後、無償召喚）
const MAGIC_BURST = "BS14-096" // 紫マジック・バースト（ライフ減少後、疲労コスト5以下破壊＋thenPay）
const ULTRAMAN_GAIA = "PB18-U01" // 青・コスト4・ウルトラマンガイア（V2）
const RED_GW = "LM18-07" // 赤・創界神（ガルドス・ランダル）
const SOCHO_COST8 = "SJ18-04" // 緑・コスト8・爪鳥
const P18_05 = "P18-05" // アルティメット・サジット・アポロドラゴン・エピタフ（青・コスト7・獣頭）
const ULTIMATE_KOURIN = "BS47-086" // 《煌臨：獣頭＆コスト4以上》（アルティメットへ煌臨）

// 対象10枚
const PB18_U02 = "PB18-U02" // ウルトラマンブル アクア
const PX18_01 = "PX18-01" // 崩龍神ドラグ・ヒュペリオン
const SJ18_07 = "SJ18-07" // 究極の神皇ムゲン・ゲイル・フェニックス
const PB18_U07 = "PB18-U07" // M78星雲
const PB18_U06 = "PB18-U06" // グリッターティガ

const SOKU_SP = "BS01-053" // 緑・コスト2・【神速】
const FLASH_MAGIC = "BS01-115" // 赤・コスト3・フラッシュマジック（アウェイクン）
const FLASH_ACCEL = "BS37-004" // 赤・フラッシュ【アクセル：コスト4(2)】
const HAND_DISCARD_ABILITY = "BS15-011" // 紫・フラッシュ手札破棄効果（BS15-011-e2）
const HAND_IMMUNE_NEXUS = "BS12-067" // 白ネクサス・Lv1-2 自分の手札は相手の効果を受けない

function createGame() {
    const s = rawCreateGame("g2106", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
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

function passAllFlash(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.isFlashTiming && guard < 10) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパスが通ること: ${err}`)
        guard++
    }
}

// ===== 1. PB18-U02 ウルトラマンブル アクア（FP18-9：noBurstEffectForPid のカード種別指定）=====
{
    // (1) 【チェンジ】：コスト7以上破壊＋ウルトラマンと回復状態で入れ替え
    const state = createGame()
    const gaia = inst(ULTRAMAN_GAIA, 3)
    gaia.isRested = true
    const oppBig = inst(COST7_SP, 2)
    state.players.p1.field[fieldZoneOf(gaia.cardId)].push(gaia)
    state.players.p2.field[fieldZoneOf(oppBig.cardId)].push(oppBig)
    state.players.p1.hand = [PB18_U02]
    state.players.p1.reserve = 10

    toAttackPhase(state)
    const dummy = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(dummy.cardId)].push(dummy)
    assert(handleAction(state, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "アタック宣言が通ること")
    yieldFlashTo(state, "p1")

    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB18-U02-e1" })
    assert(err === null, `PB18-U02 チェンジが通ること: ${err}`)
    resolveAll(state, (opts) => opts.find((o) => o.includes("入れ替える")) ?? opts[0]!)
    assert(state.players.p2.field.spirits.length === 0, "PB18-U02 チェンジ：コスト7以上の相手スピリットを破壊したこと")
    const blu = state.players.p1.field.spirits.find((s) => s.cardId === PB18_U02)
    assert(blu !== undefined && !blu.isRested, "PB18-U02 チェンジ：ウルトラマンと回復状態で入れ替わったこと")
}
{
    // (2) Lv2 アタック時：スピリット指定 → スピリットバーストは発動できて効果不発（Q18386/Q18388）、マジックバーストは通る
    const state = createGame()
    const blu = inst(PB18_U02, 3) // Lv2
    state.players.p1.field[fieldZoneOf(blu.cardId)].push(blu)
    state.players.p2.burst = COST7_SP
    state.players.p2.burstSet = true
    state.players.p2.life = 5

    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: blu.instanceId }) === null, "PB18-U02 Lv2 アタック宣言が通ること")
    resolveAll(state, (opts) => opts.find((o) => o.includes("スピリット")) ?? opts[0]!)
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受けが通ること")
    // バースト発動確認（発動自体はできる：Q18386）
    assert(state.pendingChoice !== null && state.pendingChoice.pid === "p2", "PB18-U02: スピリットバーストの発動確認が出ること（Q18386）")
    resolveAll(state, (opts) => opts.find((o) => o.includes("発動する")) ?? opts[0]!)
    assert(state.players.p2.burst === null, "PB18-U02: バースト自体は発動してエリアから離れたこと")
    assert(state.players.p2.trashCards.includes(COST7_SP), "PB18-U02: 効果不発のままトラッシュへ置かれたこと")
    assert(!state.players.p2.field.spirits.some((s) => s.cardId === COST7_SP), "PB18-U02: 指定したスピリットのバースト効果（召喚）が発揮しないこと（Q18388）")

    // 同じターンにマジックバーストをセットして別のアタックでライフ減少 → マジック指定していないので発揮する
    const atk2 = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(atk2.cardId)].push(atk2)
    state.players.p2.burst = MAGIC_BURST
    state.players.p2.burstSet = true
    state.players.p2.reserve = 10
    assert(handleAction(state, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "2回目のアタック宣言が通ること")
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受けが通ること")
    // マジックバースト発動 → 疲労コスト5以下（blu はコスト4疲労）を破壊する
    resolveAll(state, (opts) => opts.find((o) => o.includes("発動する")) ?? opts.find((o) => o.includes("いいえ")) ?? opts[0]!)
    assert(
        state.players.p1.field.spirits.length < 2,
        "PB18-U02: 指定外のマジックバースト効果は通常どおり発揮すること",
    )
}
{
    // (3) 2回発揮でスピリット・マジック両方を指定 → マジックバーストも効果・thenPay とも不発（Q18388/Q18389）
    const state = createGame()
    const blu = inst(PB18_U02, 3) // Lv2
    state.players.p1.field[fieldZoneOf(blu.cardId)].push(blu)
    state.players.p2.life = 5
    state.players.p2.reserve = 10

    toAttackPhase(state)
    // 1回目：スピリットを指定
    assert(handleAction(state, "p1", { type: "attack", instanceId: blu.instanceId }) === null, "1回目アタック")
    resolveAll(state, (opts) => opts.find((o) => o.includes("スピリット")) ?? opts[0]!)
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け")

    // 2回目：回復させてマジックを指定
    blu.isRested = false
    state.players.p2.burst = MAGIC_BURST
    state.players.p2.burstSet = true
    const atk2Err = handleAction(state, "p1", { type: "attack", instanceId: blu.instanceId })
    assert(atk2Err === null, `2回目アタック: ${atk2Err}`)
    resolveAll(state, (opts) => opts.find((o) => o.includes("マジック")) ?? opts[0]!)
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け")
    let sawThenPay = false
    let guard = 0
    while (state.pendingChoice !== null && guard < 20) {
        const ch = state.pendingChoice
        if (ch.prompt.includes("コストを支払")) sawThenPay = true
        const opt = ch.options?.find((o) => o.includes("発動する")) ?? ch.options?.[0]
        assert(handleAction(state, ch.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) }) === null, "選択解決")
        guard++
    }
    assert(!sawThenPay, "PB18-U02: マジックバーストの thenPay（コスト支払い）も発揮できないこと（Q18388）")
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === blu.instanceId), "PB18-U02: 2回発揮でマジックバーストも破壊が不発になること（Q18389）")
    // まだ同ターン中にスピリットバーストも止まっていること（Q18389）
    blu.isRested = false
    state.players.p2.burst = COST7_SP
    state.players.p2.burstSet = true
    const dummy = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(dummy.cardId)].push(dummy)
    assert(handleAction(state, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "3回目アタック")
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "ライフ受け")
    resolveAll(state, (opts) => opts.find((o) => o.includes("発動する")) ?? opts[0]!)
    assert(!state.players.p2.field.spirits.some((s) => s.cardId === COST7_SP), "PB18-U02: 2回発揮後もスピリットバーストが止まったままであること（Q18389）")

    // ターン終了後はリセットされること
    endTurn(state)
    assert(state.timedEffects.length === 0, "PB18-U02: ターン終了で解除されること")
    void enableSoulCore
}

// ===== 2. PX18-01 崩龍神ドラグ・ヒュペリオン（FP18-15：onLeaveField の相手効果起因条件）=====
{
    // (1) 相手の効果で破壊・消滅・手札バウンス → いずれも相手ライフを1減らす（Q18543）
    for (const mode of ["destroy", "vanish", "bounce"] as const) {
        const state = createGame()
        const hyp = inst(PX18_01, 1) // Lv1
        state.players.p1.field[fieldZoneOf(hyp.cardId)].push(hyp)
        state.players.p2.life = 5
        const rBefore = state.players.p2.reserve
        if (mode === "destroy") {
            resolveAction(state, "p2", null, { type: "destroy", count: 1 }, hyp.instanceId, ["red"], "magic")
        } else if (mode === "vanish") {
            resolveAction(state, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, hyp.instanceId, ["purple"], "magic")
        } else {
            resolveAction(state, "p2", null, { type: "return", to: "hand", count: 1 }, hyp.instanceId, ["white"], "magic")
        }
        resolveAll(state)
        assert(state.players.p2.life === 4 && state.players.p2.reserve === rBefore + 1, `PX18-01 (${mode}): 相手の効果で離れたとき相手ライフ-1（リザーブへ）`)
    }

    // (2) 非動作：自分の効果での破壊・バトル破壊では発火しない（Q18543）
    {
        const state = createGame()
        const hyp = inst(PX18_01, 1)
        state.players.p1.field[fieldZoneOf(hyp.cardId)].push(hyp)
        state.players.p2.life = 5
        resolveAction(state, "p1", null, { type: "destroy", side: "own", count: 1 }, hyp.instanceId, ["red"], "magic")
        resolveAll(state)
        assert(state.players.p2.life === 5, "PX18-01: 自分の効果で破壊されても相手ライフは減らないこと")
    }
    {
        const state = createGame()
        const hyp = inst(PX18_01, 1) // Lv1 BP7000
        const big = inst(COST7_SP, 3) // BP higher
        state.players.p1.field[fieldZoneOf(hyp.cardId)].push(hyp)
        state.players.p2.field[fieldZoneOf(big.cardId)].push(big)
        state.players.p2.life = 5
        toAttackPhase(state)
        assert(handleAction(state, "p1", { type: "attack", instanceId: hyp.instanceId }) === null, "PX18-01 バトル用アタック")
        passAllFlash(state)
        assert(handleAction(state, "p2", { type: "block", instanceId: big.instanceId }) === null, "相手の高BPでブロック")
        passAllFlash(state)
        resolveAll(state)
        assert(!state.players.p1.field.spirits.some((s) => s.instanceId === hyp.instanceId), "PX18-01 がバトルで破壊されたこと")
        assert(state.players.p2.life === 5, "PX18-01: バトル破壊では相手ライフが減らないこと（Q18543）")
    }

    // (3) Lv2 アタック時：赤創界神コア4個→BP15000以下破壊、コアはリザーブでなくトラッシュへ
    {
        const state = createGame()
        const hyp = inst(PX18_01, 3) // Lv2
        const gw = inst(RED_GW, 5)
        const opp1 = inst(VANILLA, 2)
        const opp2 = inst(VANILLA, 3)
        state.players.p1.field[fieldZoneOf(hyp.cardId)].push(hyp)
        state.players.p1.field.grandwalkers.push(gw)
        state.players.p2.field.spirits.push(opp1, opp2)
        const trashBefore = state.players.p2.trashCores
        const resBefore = state.players.p2.reserve

        toAttackPhase(state)
        assert(handleAction(state, "p1", { type: "attack", instanceId: hyp.instanceId }) === null, "PX18-01 Lv2 アタック")
        resolveAll(state, (opts) => opts.find((o) => o.includes("使う") || o.includes("発揮") || o.includes("はい")) ?? opts[0]!)
        assert(gw.cores === 1, `PX18-01: 赤創界神のコア4個がボイドに置かれたこと (cores=${gw.cores}, log=${JSON.stringify(state.log.slice(-6))})`)
        assert(state.players.p2.field.spirits.length === 0, "PX18-01: 相手スピリット2体が破壊されたこと")
        assert(state.players.p2.trashCores === trashBefore + 5 && state.players.p2.reserve === resBefore, "PX18-01: 破壊したスピリットのコアすべてがトラッシュに置かれたこと")
    }
}

// ===== 3. SJ18-07 究極の神皇ムゲン・ゲイル・フェニックス + P18-05（FP18-19：whileEntry: true で別カード煌臨時に追加シンボル消滅）=====
{
    // (1) SJ18-07：《煌臨》→煌臨時 WUトリガー2ヒットで緑シンボル+2＆回復、さらに同ターンアタック時 WUトリガー2ヒットでも回復はターン1回、別カード煌臨でシンボル消滅（Q18762）
    const state = createGame()
    enableSoulCore(state)
    const base = inst(SOCHO_COST8, 3) // 爪鳥・コスト8
    base.isRested = true
    const dummy = inst(VANILLA, 1)
    state.players.p1.field.spirits.push(base, dummy)
    state.players.p1.hand = [SJ18_07]
    state.players.p1.reserve = 5
    // 相手デッキ上はコスト1（コスト7の SJ18-07 より低いので2ヒット）
    state.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]

    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "SJ18-07 煌臨用アタック")
    yieldFlashTo(state, "p1")
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kErr === null, `SJ18-07 煌臨が通ること: ${kErr}`)
    resolveAll(state)
    assert(base.cardId === SJ18_07, "SJ18-07 が煌臨して上のカードになったこと")
    assert(!base.isRested, "SJ18-07 煌臨時ダブルヒットで回復したこと")
    assert(instanceSymbolCount(base) === 3, `SJ18-07 煌臨時2ヒットで究極1+緑2=3シンボルになったこと (got=${instanceSymbolCount(base)})`)

    // バトル終了でシンボル追加は切れる
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) === null, "バトル終了")
    assert(instanceSymbolCount(base) === 1, `SJ18-07 バトル終了で追加シンボルが消えたこと (got=${instanceSymbolCount(base)})`)

    // 続いて SJ18-07 がアタック → アタック時 WUトリガー2ヒットでシンボル+2、ただし同ターン2回目のダブルヒットなので回復しない
    assert(handleAction(state, "p1", { type: "attack", instanceId: base.instanceId }) === null, "SJ18-07 アタック")
    resolveAll(state)
    assert(instanceSymbolCount(base) === 3, `SJ18-07 アタック時2ヒットで3シンボルになったこと (got=${instanceSymbolCount(base)})`)
    assert(base.isRested, "SJ18-07 ダブルヒット回復はターン1回のため2回目は回復しないこと")

    // バトル中に別のカードが煌臨したら追加シンボルが消えること（Q18762）
    state.players.p1.hand = [ULTIMATE_KOURIN]
    doKourinByMode(state, "p1", ULTIMATE_KOURIN, base.instanceId, { condition: "ignore", soul: "treatAsPlaced", from: "hand", timing: "byEffect" }, () => {})
    resolveAll(state)
    assert(base.cardId === ULTIMATE_KOURIN, "別カードが上に煌臨したこと")
    assert(instanceSymbolCount(base) === 1, `SJ18-07: 別カードが煌臨したら追加シンボルが無くなること（Q18762, got=${instanceSymbolCount(base)}）`)
}
{
    // (2) P18-05（PROMO18-u01.json）：WUトリガーダブルヒットで究極シンボル+1 → バトル中に別カード煌臨で追加シンボル消滅（Q19887）
    const state = createGame()
    enableSoulCore(state)
    const epi = inst(P18_05, 3) // Lv3 (cores=3 -> Lv4)
    state.players.p1.field[fieldZoneOf(epi.cardId)].push(epi)
    state.players.p1.hand = [ULTIMATE_KOURIN]
    state.players.p1.reserve = 5
    state.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA]

    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: epi.instanceId }) === null, "P18-05 アタック")
    resolveAll(state)
    assert(instanceSymbolCount(epi) === 2, `P18-05 ダブルヒットで究極シンボル1+1=2になったこと (got=${instanceSymbolCount(epi)})`)

    // フラッシュタイミングで獣頭アルティメットの P18-05 に BS47-086 を煌臨
    yieldFlashTo(state, "p1")
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: epi.instanceId })
    assert(kErr === null, `P18-05 上への BS47-086 煌臨が通ること: ${kErr}`)
    resolveAll(state)
    assert(epi.cardId === ULTIMATE_KOURIN, "BS47-086 が P18-05 の上に煌臨したこと")
    assert(instanceSymbolCount(epi) === 1, `P18-05: 別のカードが煌臨したら追加された究極シンボルが無くなること（Q19887, got=${instanceSymbolCount(epi)}）`)
}

// ===== 4. PB18-U07 M78星雲（FP18-13：ウルトラマン含有なら同時離脱する自分スピリットすべて残す／消滅不可／Lv2破壊時4枚オープン1コスト召喚）=====
{
    // (1) 相手の効果による同時破壊：ウルトラマン1体＋非ウルトラマン1体 → M78星雲を疲労して両方とも疲労状態で残る（Q24462）
    const state = createGame()
    const u1 = inst(ULTRAMAN_GAIA, 1)
    const v1 = inst(VANILLA, 1)
    const m78 = inst(PB18_U07, 0) // Lv1
    state.players.p1.field.spirits.push(u1, v1)
    state.players.p1.field[fieldZoneOf(m78.cardId)].push(m78)

    resolveAction(state, "p2", null, { type: "destroy", count: 99, filter: { kinds: ["spirit"] } })
    resolveAll(state, (opts) => opts.find((o) => o === "残す" || o.includes("残")) ?? opts[0]!)
    assert(m78.isRested, "PB18-U07: M78星雲が疲労してコストを支払ったこと")
    assert(state.players.p1.field.spirits.length === 2, `PB18-U07: ウルトラマンと非ウルトラマンの両方が残ったこと (len=${state.players.p1.field.spirits.length})`)
    assert(u1.isRested && v1.isRested, "PB18-U07: 残ったスピリットが両方とも疲労状態であること")
}
{
    // (2) 相手の効果による同時バウンス：ウルトラマン1体＋非ウルトラマン1体 → M78星雲を疲労して両方とも疲労状態で残る（Q24462）
    const state = createGame()
    const u1 = inst(ULTRAMAN_GAIA, 1)
    const v1 = inst(VANILLA, 1)
    const m78 = inst(PB18_U07, 0)
    state.players.p1.field.spirits.push(u1, v1)
    state.players.p1.field[fieldZoneOf(m78.cardId)].push(m78)

    resolveAction(state, "p2", null, { type: "return", to: "hand", count: 99, filter: { kinds: ["spirit"] } })
    resolveAll(state, (opts) => opts.find((o) => o.includes("残")) ?? opts[0]!)
    assert(m78.isRested, "PB18-U07(バウンス): M78星雲が疲労したこと")
    assert(state.players.p1.field.spirits.length === 2, `PB18-U07(バウンス): 両方がフィールドに残ったこと (len=${state.players.p1.field.spirits.length})`)
    assert(u1.isRested && v1.isRested, "PB18-U07(バウンス): 両方が疲労状態であること")
}
{
    // (3) 相手の効果による消滅では使えない（Q24461）＆非ウルトラマンだけの破壊では使えない
    const state = createGame()
    const u1 = inst(ULTRAMAN_GAIA, 1)
    const m78 = inst(PB18_U07, 0)
    state.players.p1.field[fieldZoneOf(u1.cardId)].push(u1)
    state.players.p1.field[fieldZoneOf(m78.cardId)].push(m78)

    resolveAction(state, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, u1.instanceId, ["purple"], "magic")
    resolveAll(state)
    assert(state.players.p1.field.spirits.length === 0, "PB18-U07: 消滅ではフィールドに残せないこと（Q24461）")
    assert(!m78.isRested, "PB18-U07: 消滅ではM78星雲は疲労しないこと")

    // 非ウルトラマンだけ破壊
    const v1 = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(v1.cardId)].push(v1)
    resolveAction(state, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    resolveAll(state)
    assert(state.players.p1.field.spirits.length === 0, "PB18-U07: ウルトラマンが含まれなければ残せないこと")
    assert(!m78.isRested, "PB18-U07: ウルトラマン不在ならM78星雲は疲労しないこと")
}
{
    // (4) Lv2『相手によるこのネクサスの破壊時』：デッキ上4枚オープン → ウルトラマン2体を1コストずつ支払って召喚、残り2枚破棄
    const state = createGame()
    state.interactiveTargets = false
    const m78 = inst(PB18_U07, 1) // Lv2
    state.players.p1.field[fieldZoneOf(m78.cardId)].push(m78)
    state.players.p1.reserve = 6
    state.players.p1.deck = [PB18_U02, VANILLA, PB18_U02, VANILLA, VANILLA]

    resolveAction(state, "p2", null, { type: "removeOneOfAnyType", mode: "destroy", types: ["nexus"] }, m78.instanceId, ["red"], "magic")
    resolveAll(state)
    assert(state.players.p1.field.nexuses.length === 0, "PB18-U07 Lv2: M78星雲が破壊されたこと")
    const summonedIds = state.players.p1.field.spirits.map((s) => s.cardId).sort()
    assert(
        summonedIds.length === 2 && summonedIds[0] === PB18_U02 && summonedIds[1] === PB18_U02,
        `PB18-U07 Lv2: オープンした4枚からウルトラマン2体を召喚したこと (got=${JSON.stringify(summonedIds)})`,
    )
    // リザーブ6 + 破壊されたM78星雲のLv2コア1 - (1コスト+維持1)×2体 = 3
    assert(state.players.p1.reserve === 3, `PB18-U07 Lv2: 1コストずつ×2体＋維持コア1ずつ×2体でリザーブ3残り (got=${state.players.p1.reserve})`)
    assert(
        state.players.p1.trashCards.filter((c) => c === VANILLA).length === 2,
        `PB18-U07 Lv2: 残った2枚が破棄されたこと (trash=${JSON.stringify(state.players.p1.trashCards)})`,
    )
}

// ===== 5. PB18-U06 グリッターティガ（FP18-12：手札使用税・全7経路＋煌臨中+2＋手札耐性 Q18395＋画面共通判定）=====
{
    // (1) 名前扱い「ウルトラマン」＋《煌臨》＋煌臨/アタック時の最高コスト破壊
    const state = createGame()
    enableSoulCore(state)
    const blueBase = inst(PB18_U06, 1) // 青・コスト9（青＆コスト6以上を満たす）
    const oppLow = inst(VANILLA, 1) // コスト1
    const oppHigh = inst(COST7_SP, 1) // コスト7（最高コスト）
    state.players.p1.field[fieldZoneOf(blueBase.cardId)].push(blueBase)
    state.players.p1.hand = [PB18_U06]
    state.players.p2.field.spirits.push(oppLow, oppHigh)
    toAttackPhase(state)
    assert(handleAction(state, "p1", { type: "attack", instanceId: blueBase.instanceId }) === null, "PB18-U06 煌臨用アタック")
    // アタック時で最高コスト（oppHigh）が破壊される
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 1 && state.players.p2.field.spirits[0]!.instanceId === oppLow.instanceId, "PB18-U06 アタック時: 最もコストの高い相手スピリットが破壊されたこと")
    // フラッシュで2枚目の PB18-U06 を煌臨 → 煌臨時で残った oppLow も破壊
    yieldFlashTo(state, "p1")
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: blueBase.instanceId }) === null, "PB18-U06 煌臨が通ること")
    resolveAll(state)
    assert((blueBase.kourinOrigins?.length ?? 0) === 1, "PB18-U06 が煌臨中になったこと")
    assert(state.players.p2.field.spirits.length === 0, "PB18-U06 煌臨時: 残りの最高コスト相手スピリットも破壊されたこと")
}
{
    // (2) 手札使用税（Lv2 アタック中：2コア）を全7経路（召喚・配置・マジック・アクセル・チェンジ・煌臨・手札効果）で検証＋handUsageOptions とサーバーの一致確認
    const setupAttack = (kourin: boolean) => {
        const s = createGame()
        enableSoulCore(s)
        const tiga = inst(PB18_U06, 3) // Lv2
        if (kourin) tiga.kourinOrigins = [PB18_U06]
        s.players.p1.field[fieldZoneOf(tiga.cardId)].push(tiga)
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: tiga.instanceId }) === null, "PB18-U06 Lv2 アタック")
        resolveAll(s)
        // フラッシュ優先権は p2 にある
        return { s, tiga }
    }

    // 2a. 召喚（【神速】BS01-053：コスト2+維持1=3、税2 → 4個では不可、5個で可）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [SOKU_SP]
        s.players.p2.reserve = 4
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "summon")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(召喚/画面): 4コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) !== null, "PB18-U06(召喚/サーバー): 4コアで拒否")
        s.players.p2.reserve = 5
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "summon")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(召喚/画面): 5コアで可")
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "PB18-U06(召喚/サーバー): 5コアで通ること")
        assert(s.players.p2.reserve === 0, `PB18-U06(召喚): コスト2+維持1+税2=5消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // 2b. ネクサスの配置（アタックステップ中は配置不可だが、handUsageOptions と validateSetNexus / doSetNexus の両方が共通関数 handCardUseTaxDenial を通ることを確認）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [PB18_U07]
        s.players.p2.reserve = 5
        const opt = handUsageOptions(s, "p2", 0).find((o) => o.kind === "summon")!
        assert(!opt.usable && opt.denial !== null, "PB18-U06(配置/画面): アタックステップ中は配置不可")
        assert(handleAction(s, "p2", { type: "setNexus", handIndex: 0 }) !== null, "PB18-U06(配置/サーバー): アタックステップ中は配置拒否")
    }

    // 2c. マジック（BS01-114：コスト3、税2 → 4個では不可、5個で可）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [FLASH_MAGIC]
        s.players.p2.reserve = 4
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(マジック/画面): 4コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) !== null, "PB18-U06(マジック/サーバー): 4コアで拒否")
        s.players.p2.reserve = 5
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "magic")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(マジック/画面): 5コアで可")
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "PB18-U06(マジック/サーバー): 5コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(マジック): コスト3+税2=5消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // 2d. 【アクセル】（BS37-004：コスト4、税2 → 5個では不可、6個で可）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [FLASH_ACCEL]
        s.players.p2.reserve = 5
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(アクセル/画面): 5コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) !== null, "PB18-U06(アクセル/サーバー): 5コアで拒否")
        s.players.p2.reserve = 6
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(アクセル/画面): 6コアで可")
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "PB18-U06(アクセル/サーバー): 6コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(アクセル): コスト4+税2=6消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // 2e. 【チェンジ】（PB18-U02：コスト5、税2 → 6個では不可、7個で可）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [PB18_U02]
        s.players.p2.reserve = 6
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(チェンジ/画面): 6コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "PB18-U02-e1" }) !== null, "PB18-U06(チェンジ/サーバー): 6コアで拒否")
        s.players.p2.reserve = 7
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(チェンジ/画面): 7コアで可")
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "PB18-U02-e1" }) === null, "PB18-U06(チェンジ/サーバー): 7コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(チェンジ): コスト5+税2=7消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // 2f. 《煌臨》（PB18-U06：ソウルコアがリザーブにあるので 1+税2=3 → 2個では不可、3個で可）
    {
        const { s } = setupAttack(false)
        const base = inst(PB18_U06, 1)
        s.players.p2.field[fieldZoneOf(base.cardId)].push(base)
        s.players.p2.hand = [PB18_U06]
        s.players.p2.reserve = 2
        s.players.p2.soulCore = { zone: "reserve" }
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "kourin")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(煌臨/画面): 2コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) !== null, "PB18-U06(煌臨/サーバー): 2コアで拒否")
        s.players.p2.reserve = 3
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "kourin")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(煌臨/画面): 3コアで可")
        assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "PB18-U06(煌臨/サーバー): 3コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(煌臨): ソウルコア1+税2=3消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // 2g. 手札から使う効果（BS15-011-e2：手札破棄コスト0、税2 → 1個では不可、2個で可）
    {
        const { s } = setupAttack(false)
        s.players.p2.hand = [HAND_DISCARD_ABILITY]
        s.players.p2.reserve = 1
        const optNg = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(!optNg.usable && optNg.denial !== null, `PB18-U06(手札効果/画面): 1コアで不可 (denial=${optNg.denial})`)
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) !== null, "PB18-U06(手札効果/サーバー): 1コアで拒否")
        s.players.p2.reserve = 2
        const optOk = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(optOk.usable && optOk.denial === null, "PB18-U06(手札効果/画面): 2コアで可")
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) === null, "PB18-U06(手札効果/サーバー): 2コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(手札効果): 税2消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // (3) 【煌臨中】なら +2個＝合計4個（手札効果で3個不可・4個可）
    {
        const { s } = setupAttack(true)
        s.players.p2.hand = [HAND_DISCARD_ABILITY]
        s.players.p2.reserve = 3
        assert(handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!.denial !== null, "PB18-U06(煌臨中/画面): 3コアで不可")
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) !== null, "PB18-U06(煌臨中/サーバー): 3コアで拒否")
        s.players.p2.reserve = 4
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) === null, "PB18-U06(煌臨中/サーバー): 4コアで通ること")
        resolveAll(s)
        assert(s.players.p2.reserve === 0, `PB18-U06(煌臨中): 税4消費でリザーブ0 (got=${s.players.p2.reserve})`)
    }

    // (4) 手札が相手の効果を受けないなら掛からない（Q18395）
    {
        const { s } = setupAttack(true)
        s.players.p2.field.nexuses.push(inst(HAND_IMMUNE_NEXUS, 0))
        s.players.p2.hand = [HAND_DISCARD_ABILITY]
        s.players.p2.reserve = 0
        const opt = handUsageOptions(s, "p2", 0).find((o) => o.kind === "handAbility")!
        assert(opt.usable && opt.denial === null, "PB18-U06(手札耐性/画面): リザーブ0でも使用可（Q18395）")
        assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) === null, "PB18-U06(手札耐性/サーバー): リザーブ0でも通ること（Q18395）")
    }
}

// ===== 6. LM18-06 神海王子グロウ・オーシャン（FP18-1：アタック時デッキ1枚破棄／Lv2-3【小界放：1】ポセイドンの【神域】発揮・Q19012）=====
{
    const LM18_06 = "LM18-06"
    const POSEIDON = "BS47-X09"

    // (1) アタック時：相手のデッキを上から1枚破棄
    {
        const s = createGame()
        const ocean = inst(LM18_06, 1) // Lv1
        s.players.p1.field[fieldZoneOf(ocean.cardId)].push(ocean)
        s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ocean.instanceId }) === null, "LM18-06: アタック宣言")
        resolveAll(s)
        assert(s.players.p2.deck.length === 2, `LM18-06: アタック時デッキ1枚破棄 (deck=${s.players.p2.deck.length})`)
        assert(s.players.p2.trashCards.length === 1, `LM18-06: トラッシュに1枚置かれたこと (trash=${s.players.p2.trashCards.length})`)
    }

    // (2) Lv2【小界放：1】：コア1個のポセイドンからコア1個をトラッシュに置いて相手の手札マジックを無効化、さらにポセイドン自身のターン1回枠も消費（Q19012）
    {
        const s = createGame()
        const ocean = inst(LM18_06, 4) // Lv2
        const pos = inst(POSEIDON, 1) // コア1個（通常の【神域】は4個必要で不可）
        const p2sp = inst(VANILLA, 1)
        s.players.p1.field[fieldZoneOf(ocean.cardId)].push(ocean)
        s.players.p1.field.grandwalkers.push(pos)
        s.players.p2.field[fieldZoneOf(p2sp.cardId)].push(p2sp)
        s.players.p2.hand = [FLASH_MAGIC, FLASH_MAGIC]
        s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
        s.players.p2.reserve = 20
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ocean.instanceId }) === null, "LM18-06(2): アタック宣言")
        resolveAll(s)
        const trashBefore = s.players.p1.trashCores
        const logLen1 = s.log.length
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "LM18-06(2): 相手マジック使用")
        resolveAll(s, (opts) => opts.find((o) => o.includes("無効")) ?? opts[0]!)
        assert(pos.cores === 0, `LM18-06(2): ポセイドンのコア1個が減ったこと (cores=${pos.cores})`)
        assert(s.players.p1.trashCores === trashBefore + 1, `LM18-06(2): 自分のトラッシュに1個置かれたこと (trashCores=${s.players.p1.trashCores})`)
        assert(s.log.slice(logLen1).some((l) => l.includes("無効になった")), "LM18-06(2): 相手マジックが無効になったこと")

        // 同ターンにポセイドンにコアを4個戻しても、ポセイドン自身の【神域】はすでに使用済みなので2回目は無効化できない（Q19012）
        pos.cores = 4
        s.players.p1.field.spirits = [] // LM18-06を退けてポセイドン自身の可否を確認
        yieldFlashTo(s, "p2")
        const logLen2 = s.log.length
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "LM18-06(2): 相手2回目マジック使用")
        assert(s.pendingChoice === null || !s.pendingChoice.prompt.includes("無効"), "LM18-06(2): Q19012 ポセイドン自身の【神域】もターン1回消費済みで無効化確認が出ないこと")
        resolveAll(s)
        assert(!s.log.slice(logLen2).some((l) => l.includes("無効になった")), "LM18-06(2): 2回目のマジックは無効化されず解決されたこと")
    }

    // (3) Q19012 逆方向：ポセイドン自身が先に【神域】を使ったターン、そのポセイドンでは【小界放】不可だが、別の未使用ポセイドンがいればそちらで可
    {
        const s = createGame()
        const ocean = inst(LM18_06, 1) // 最初はLv1（ポセイドン自身で無効化させるため）
        const pos1 = inst(POSEIDON, 5)
        const pos2 = inst(POSEIDON, 1)
        const p2sp = inst(VANILLA, 1)
        s.players.p1.field[fieldZoneOf(ocean.cardId)].push(ocean)
        s.players.p1.field.grandwalkers.push(pos1)
        s.players.p2.field[fieldZoneOf(p2sp.cardId)].push(p2sp)
        s.players.p2.hand = [FLASH_MAGIC, FLASH_MAGIC, FLASH_MAGIC]
        s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
        s.players.p2.reserve = 20
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ocean.instanceId }) === null, "LM18-06(3): アタック宣言")
        resolveAll(s)
        // 1回目：pos1 自身の【神域】で無効化（コア4→ボイド、残り1）
        const logLen1 = s.log.length
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "LM18-06(3): 1回目マジック")
        resolveAll(s, (opts) => opts.find((o) => o.includes("無効")) ?? opts[0]!)
        assert(pos1.cores === 1, `LM18-06(3): pos1自身の【神域】で4個消費 (cores=${pos1.cores})`)
        assert(s.log.slice(logLen1).some((l) => l.includes("無効になった")), "LM18-06(3): 1回目マジックは無効化されたこと")

        // LM18-06 を Lv2 にして2回目マジック：pos1 は使用済みなので無効化できない（Q19012）
        ocean.cores = 4
        yieldFlashTo(s, "p2")
        const logLen2 = s.log.length
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "LM18-06(3): 2回目マジック")
        assert(s.pendingChoice === null || !s.pendingChoice.prompt.includes("無効"), "LM18-06(3): Q19012 使用済みpos1では【小界放】が出ないこと")
        resolveAll(s)
        assert(!s.log.slice(logLen2).some((l) => l.includes("無効になった")), "LM18-06(3): 2回目マジックが通ったこと")

        // 未使用の pos2 を場に出して3回目マジック：pos2 のコア1個で【小界放】できる（Q19012）
        s.players.p1.field.grandwalkers.push(pos2)
        yieldFlashTo(s, "p2")
        const logLen3 = s.log.length
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "LM18-06(3): 3回目マジック")
        assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("無効"), "LM18-06(3): Q19012 別の未使用ポセイドンがあれば【小界放】で確認が出ること")
        resolveAll(s, (opts) => opts.find((o) => o.includes("無効")) ?? opts[0]!)
        assert(pos2.cores === 0, "LM18-06(3): pos2のコア1個が消費されたこと")
        assert(s.log.slice(logLen3).some((l) => l.includes("無効になった")), "LM18-06(3): 3回目マジックが無効化されたこと")
    }
}

// ===== 7. LM18-04 聖刻兵アーリー・ジェフティ（FP18-1：【小界放：1】トトの【神域】を「スピリット」読み替えで発揮／耐性）=====
{
    const LM18_04 = "LM18-04"
    const THOTH = "BS47-X08"
    const ARMED_SPIRIT = "BS47-038" // 系統「武装」を持つスピリット（聖刻兵シールダー・ジェネス）

    // (1) 自分のメインステップに系統「武装」スピリットを召喚 → トトのコア1個をトラッシュに置き、召喚されたスピリットが相手の効果を受けない
    {
        const s = createGame()
        const jefty = inst(LM18_04, 1)
        const thoth = inst(THOTH, 1) // コア1個（通常は2個必要で不可）
        s.players.p1.field[fieldZoneOf(jefty.cardId)].push(jefty)
        s.players.p1.field.grandwalkers.push(thoth)
        s.players.p1.hand = [ARMED_SPIRIT, VANILLA, ARMED_SPIRIT] // 武装スピリット、非武装スピリット、2体目の武装スピリット
        s.players.p1.reserve = 20
        s.players.p1.oracleMode = "ask"
        s.turnPlayer = "p1"
        s.phase = "main"

        // 武装スピリット（BS47-038）を召喚
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "LM18-04(1): 武装スピリット召喚")
        const trashAfterSummon = s.players.p1.trashCores
        for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
            const pc = s.pendingChoice
            if (pc.prompt.includes("創界神トト")) {
                // 《神託》を断ってトトのコアを1個のままにする
                assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "LM18-04(1): 神託をスキップ")
            } else {
                const opt = pc.options?.[0]
                assert(handleAction(s, pc.pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }) === null, "LM18-04(1): 小界放を発揮")
            }
        }
        assert(thoth.cores === 0, `LM18-04(1): トトのコア1個が減ったこと (cores=${thoth.cores})`)
        assert(s.players.p1.trashCores === trashAfterSummon + 1, `LM18-04(1): トラッシュに1個置かれたこと (got=${s.players.p1.trashCores}, before=${trashAfterSummon})`)

        const summoned = s.players.p1.field.spirits[1]!
        // 相手の赤のマジックで破壊を試みる → 耐性で破壊されない！
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, summoned.instanceId, ["red"], "magic")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === summoned.instanceId), "LM18-04(1): トトの【神域】で相手の効果を受けないこと")

        // ターンに1回なので、トトにコアを戻して2体目の武装スピリットを召喚しても小界放は発動しない
        thoth.cores = 1
        s.players.p1.oracleMode = "auto"
        assert(handleAction(s, "p1", { type: "summon", handIndex: 1, cores: 1 }) === null, "LM18-04(1): 2体目の武装スピリット召喚")
        assert(s.pendingChoice === null, "LM18-04(1): ターン1回済みで2体目には小界放の確認が出ないこと")
    }

    // (2) 系統「武装」を持たないスピリット召喚では発動しない
    {
        const s = createGame()
        const jefty = inst(LM18_04, 1)
        const thoth = inst(THOTH, 1)
        s.players.p1.field[fieldZoneOf(jefty.cardId)].push(jefty)
        s.players.p1.field.grandwalkers.push(thoth)
        s.players.p1.hand = [VANILLA]
        s.players.p1.reserve = 10
        s.turnPlayer = "p1"
        s.phase = "main"
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "LM18-04(2): 非武装スピリット召喚")
        assert(s.pendingChoice === null, "LM18-04(2): 非武装スピリットでは発動しないこと")
        assert(thoth.cores === 1, "LM18-04(2): トトのコアが減っていないこと")
    }

    // (3) 常時耐性：相手のネクサス／紫のスピリットの効果を受けない（赤のスピリットの効果は受ける）
    {
        const s = createGame()
        const jefty = inst(LM18_04, 1)
        s.players.p1.field[fieldZoneOf(jefty.cardId)].push(jefty)
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, jefty.instanceId, ["red"], "nexus")
        assert(s.players.p1.field.spirits.length === 1, "LM18-04(3): 相手のネクサス効果を受けないこと")
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, jefty.instanceId, ["purple"], "spirit")
        assert(s.players.p1.field.spirits.length === 1, "LM18-04(3): 相手の紫のスピリット効果を受けないこと")
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, jefty.instanceId, ["red"], "spirit")
        assert(s.players.p1.field.spirits.length === 0, "LM18-04(3): 相手の赤のスピリット効果は受けること")
    }
}

// ===== 8. LM18-10 大牙 和巳（FP18-4：配置時1コスト邪神アルティメット召喚＋2コア／Lv2【神技：∞】アタック中邪神アルティメットの【ソウルドライブ】代替支払い）=====
{
    const LM18_10 = "LM18-10"
    const JASHIN_ATTACK_SD = "BS38-X06" // 邪神アルティメット（Lv4-5アタック時【ソウルドライブ】）
    const JASHIN_SUMMON_SD = "BS38-051" // 邪神アルティメット（Lv3-5召喚時【ソウルドライブ】）

    // (1) 配置時：手札の邪神アルティメットを1コスト召喚＋ボイドからコア2個
    {
        const s = createGame()
        s.players.p1.field.spirits.push(inst(VANILLA, 1)) // BS38-X06 の召喚条件（コスト1以上1体）を満たす
        s.players.p1.hand = [LM18_10, JASHIN_ATTACK_SD]
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        s.players.p1.reserve = 10
        s.players.p1.oracleMode = "ask"
        s.turnPlayer = "p1"
        s.phase = "main"
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "LM18-10(1): 配置")
        for (let i = 0; i < 15 && s.pendingChoice !== null; i++) {
            const pc = s.pendingChoice
            if (pc.prompt.includes("神託") || pc.prompt.includes("デッキ")) {
                assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "LM18-10(1): 配置時神託をスキップ")
            } else if (pc.kind === "card") {
                assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: 0 }) === null, "LM18-10(1): 邪神アルティメットを選択")
            } else {
                const opt = pc.options?.[0]
                assert(handleAction(s, pc.pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }) === null, "LM18-10(1): 確認解決")
            }
        }
        assert(s.players.p1.field.ultimates.some((u) => u.cardId === JASHIN_ATTACK_SD), "LM18-10(1): 邪神アルティメットを1コスト召喚したこと")
        const kazumi = s.players.p1.field.grandwalkers.find((g) => g.cardId === LM18_10)!
        assert(kazumi.cores >= 2, `LM18-10(1): 配置時効果でボイドからコア2個が置かれたこと (cores=${kazumi.cores})`)
    }

    // (2) Lv2【神技：∞】：ソウルコアがすでに除外済みでも、アタック中邪神アルティメットの【ソウルドライブ】をコアすべてボイドで発揮できる（Q24484）
    {
        const s = createGame()
        const kazumi = inst(LM18_10, 8) // Lv2（コア8個）
        const jashin = inst(JASHIN_ATTACK_SD, 3) // Lv4（3コア）
        s.players.p1.field.grandwalkers.push(kazumi)
        s.players.p1.field[fieldZoneOf(jashin.cardId)].push(jashin)
        s.players.p1.hand = [MAGIC_BURST] // BS38-X06 のソウルドライブ（手札からバースト発動）の成立条件
        s.players.p1.soulCore = { zone: "removed" } // すでに除外済み（Q24484）
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
        s.turnPlayer = "p1"
        s.phase = "attack"
        const logBefore = s.log.length
        assert(handleAction(s, "p1", { type: "attack", instanceId: jashin.instanceId }) === null, "LM18-10(2): アタック宣言")
        resolveAll(s)
        assert(kazumi.cores === 0, `LM18-10(2): 大牙和巳のコア8個すべてがボイドに置かれたこと (cores=${kazumi.cores})`)
        assert(s.log.slice(logBefore).some((l) => l.includes("【神技：∞】")), "LM18-10(2): 【神技：∞】でソウルドライブを発揮したログがあること")
    }

    // (3) Q24483：Lv3 のとき、Lv4 から発揮する【ソウルドライブ】は大牙和巳 Lv2 があっても発揮できない
    {
        const s = createGame()
        const kazumi = inst(LM18_10, 7)
        const jashin = inst(JASHIN_ATTACK_SD, 1) // Lv3（1コア）
        s.players.p1.field.grandwalkers.push(kazumi)
        s.players.p1.field[fieldZoneOf(jashin.cardId)].push(jashin)
        s.players.p1.hand = [MAGIC_BURST]
        s.players.p1.soulCore = { zone: "removed" }
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: jashin.instanceId }) === null, "LM18-10(3): Lv3アタック宣言")
        assert(s.pendingChoice === null, "LM18-10(3): Q24483 Lv3ではLv4【ソウルドライブ】の確認が出ないこと")
        assert(kazumi.cores === 7, "LM18-10(3): 大牙和巳のコアが減っていないこと")
    }

    // (4) Q24485：召喚時の【ソウルドライブ】では大牙和巳 Lv2 の代替支払いは使えない
    {
        const s = createGame()
        const kazumi = inst(LM18_10, 7)
        s.players.p1.field.grandwalkers.push(kazumi)
        s.players.p1.hand = [JASHIN_SUMMON_SD]
        s.players.p1.life = 3 // 召喚条件（ライフ3以下）
        s.players.p1.reserve = 10
        s.players.p1.soulCore = { zone: "removed" } // ソウルコア除外済み
        s.players.p2.field.spirits.push(inst(VANILLA, 2))
        s.turnPlayer = "p1"
        s.phase = "main"
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "LM18-10(4): 召喚時SD持ち邪神召喚")
        resolveAll(s)
        assert(kazumi.cores >= 7, `LM18-10(4): Q24485 召喚時ソウルドライブには使えないこと (cores=${kazumi.cores})`)
        assert(s.players.p2.field.spirits.length === 1, "LM18-10(4): 召喚時ソウルドライブが発揮していないこと")
    }

    // (5) ソウルコアと大牙和巳 Lv2 の両方が使えるとき、支払い方法の選択肢に両方が出る
    {
        const s = createGame()
        const kazumi = inst(LM18_10, 7)
        const jashin = inst(JASHIN_ATTACK_SD, 3)
        s.players.p1.field.grandwalkers.push(kazumi)
        s.players.p1.field[fieldZoneOf(jashin.cardId)].push(jashin)
        s.players.p1.hand = [MAGIC_BURST]
        s.players.p1.soulCore = { zone: "instance", instanceId: jashin.instanceId }
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: jashin.instanceId }) === null, "LM18-10(5): アタック宣言")
        // 1段目：ソウルドライブを発揮するか確認 → はい
        if (s.pendingChoice && s.pendingChoice.options && s.pendingChoice.options.length === 1) {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "LM18-10(5): 発動確認")
        }
        assert(
            s.pendingChoice !== null &&
                s.pendingChoice.options !== undefined &&
                s.pendingChoice.options.some((o) => o.includes("ソウルコア")) &&
                s.pendingChoice.options.some((o) => o.includes("大牙 和巳")),
            `LM18-10(5): 支払い方法の選択肢にソウルコアと大牙和巳の両方が出ること (opts=${JSON.stringify(s.pendingChoice?.options)})`,
        )
        const kazumiOpt = s.pendingChoice!.options!.find((o) => o.includes("大牙 和巳"))!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: kazumiOpt }) === null, "LM18-10(5): 大牙和巳の代替支払いを選択")
        resolveAll(s)
        assert(kazumi.cores === 0, "LM18-10(5): 大牙和巳のコアが0になったこと")
        assert(s.players.p1.soulCore?.zone === "instance", "LM18-10(5): ソウルコアは除外されず残っていること")
    }
}

// ============================================================
// 9. PX18-02 崩女神ルーラー・テミス（FP18-16）
// ============================================================
{
    const PX18_02 = "PX18-02"
    const TOTO = "BS47-X08"
    const HYAKUSHIKI = "BS01-099" // Lv2(3コア)『自分のドローステップ』ドロー+1枚
    const NAUMAN = "BS15-X04" // Lv2(3コア) アタックステップ終了後に追加ステップ

    // (1) Lv1-2【重装甲：赤/紫/緑/黄】— 赤/黄は受けず、青は受ける
    {
        const s = createGame()
        const themis = inst(PX18_02, 1)
        s.players.p1.field[fieldZoneOf(themis.cardId)].push(themis)
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, themis.instanceId, ["red"], "spirit")
        assert(s.players.p1.field.spirits.length === 1, "PX18-02(1): 赤の相手スピリット効果を受けないこと")
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, themis.instanceId, ["yellow"], "magic")
        assert(s.players.p1.field.spirits.length === 1, "PX18-02(1): 黄の相手マジック効果を受けないこと")
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, themis.instanceId, ["blue"], "spirit")
        assert(s.players.p1.field.spirits.length === 0, "PX18-02(1): 青の相手スピリット効果は受けること")
    }

    // (2) Lv2アタック時：白創界神コア4個ボイド → 離れても残り（Q18547）、
    // 次の自分のターンはコア/メイン/アタックがすべてドローステップになり、
    // ドローステップ効果（百識の谷Lv2）が4回すべて働き（Q18549）、
    // ナウマンガルドLv2の追加ステップはアタックステップが無いため発揮しない（Q18551）。
    // さらにその次の自分のターンは通常に戻る。
    {
        const s = createGame()
        const themis = inst(PX18_02, 2)
        const toto = inst(TOTO, 5)
        const valley = inst(HYAKUSHIKI, 3) // Lv2: ドローステップごとに+1ドロー
        const nauman = inst(NAUMAN, 5) // Lv2: アタックステップ終了後に追加ステップ
        s.players.p1.field[fieldZoneOf(themis.cardId)].push(themis)
        s.players.p1.field.grandwalkers.push(toto)
        s.players.p1.field[fieldZoneOf(valley.cardId)].push(valley)
        s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
        s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
        s.players.p1.reserve = 2
        s.turn = 2
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: themis.instanceId }) === null, "PX18-02(2): アタック宣言")
        resolveAll(s)
        assert(toto.cores === 1, `PX18-02(2): 白創界神のコア4個がボイドに置かれたこと (cores=${toto.cores})`)
        assert(s.nextOwnStepsReplaced?.p1 !== undefined, "PX18-02(2): 次の自分のターンのステップ変更が予約されたこと")

        // Q18547: 予約後にルーラー・テミスがフィールドを離れても残る
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== themis.instanceId)
        s.players.p1.trashCards.push(PX18_02)

        // フラッシュ解決・バトル終了 → p1ターン終了
        s.battle = null
        assert(handleAction(s, "p1", { type: "endTurn" }) === null, "PX18-02(2): p1ターン終了")
        const st = (): { tp: string; ph: string } => ({ tp: s.turnPlayer, ph: s.phase })
        assert(st().tp === "p2" && st().ph === "main", `PX18-02(2): p2のターンに移ったこと (tp=${s.turnPlayer}, phase=${s.phase})`)

        // Q18551 検証用に Lv2 ナウマンガルドを p1 の場に置く
        s.players.p1.field[fieldZoneOf(nauman.cardId)].push(nauman)

        const handBefore = s.players.p1.hand.length
        const reserveBefore = s.players.p1.reserve

        // p2がターン終了 → p1の置換ターンが走り、コア/ドロー/メイン/アタック計4回のドローステップを終えてそのままp2へ戻る
        assert(handleAction(s, "p2", { type: "endTurn" }) === null, "PX18-02(2): p2ターン終了→p1置換ターン実行")
        assert(s.pendingChoice === null, `PX18-02(2): Q18551 アタックステップが無いためナウマンガルドの確認が出ないこと (choice=${s.pendingChoice?.kind})`)
        assert(st().tp === "p2" && st().ph === "main", `PX18-02(2): メイン/アタックを行わず自動でターン終了しp2のメインへ進むこと (tp=${s.turnPlayer}, phase=${s.phase})`)
        assert(
            s.players.p1.hand.length - handBefore === 8,
            `PX18-02(2): Q18547/Q18549 4回のドローステップ×(通常1+百識の谷1)=8枚ドローしたこと (drawn=${s.players.p1.hand.length - handBefore})`,
        )
        assert(
            s.players.p1.reserve === reserveBefore,
            `PX18-02(2): コアステップが無いためリザーブが増えないこと (before=${reserveBefore}, after=${s.players.p1.reserve})`,
        )

        // さらに次のp1のターンは通常どおり（予約は1回限り）
        const handBeforeNext = s.players.p1.hand.length
        const reserveBeforeNext = s.players.p1.reserve
        assert(handleAction(s, "p2", { type: "endTurn" }) === null, "PX18-02(2): p2の次ターン終了→p1通常ターン")
        assert(st().tp === "p1" && st().ph === "main", `PX18-02(2): 次のp1ターンは通常どおりメインステップで止まること (tp=${s.turnPlayer}, phase=${s.phase})`)
        assert(s.players.p1.reserve === reserveBeforeNext + 1, "PX18-02(2): 通常ターンではコアステップで+1されること")
        assert(s.players.p1.hand.length - handBeforeNext === 2, "PX18-02(2): 通常ターンではドローステップ1回（2枚）であること")
    }

    // (3) 白創界神のコアが3個しか無ければ予約されない
    {
        const s = createGame()
        const themis = inst(PX18_02, 2)
        const toto = inst(TOTO, 3)
        s.players.p1.field[fieldZoneOf(themis.cardId)].push(themis)
        s.players.p1.field.grandwalkers.push(toto)
        s.turn = 2
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: themis.instanceId }) === null, "PX18-02(3): アタック宣言")
        assert(s.pendingChoice === null, "PX18-02(3): コア不足で発動確認が出ないこと")
        assert(toto.cores === 3 && s.nextOwnStepsReplaced === undefined, "PX18-02(3): 予約されないこと")
    }
}

// ============================================================
// 10. SJ18-09 輝きの神皇ゲイル・フェニックス・オーバーレイ（FP18-20）
// ============================================================
{
    const SJ18_09 = "SJ18-09"
    const GALE_BASE = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（爪鳥・コスト6）
    const IMAJIN_1 = "BS35-068" // 式鬼魔神（異魔神・左右コスト4以上）
    const IMAJIN_2 = "BS35-067" // 武龍魔神（異魔神・左右コスト4以上）
    const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（通常ブレイヴ・コスト3以上）

    // (1) 《煌臨：爪鳥＆コスト5以上》
    {
        const s = createGame()
        const base = inst(GALE_BASE, 1)
        const nonSocho = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(base, nonSocho)
        s.players.p1.hand = [SJ18_09]
        s.players.p1.reserve = 2
        s.players.p1.soulCore = { zone: "reserve" }
        s.turn = 2
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: nonSocho.instanceId }) === null, "SJ18-09(1): アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "SJ18-09(1): p2フラッシュパス")
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonSocho.instanceId }) !== null,
            "SJ18-09(1): 爪鳥/コスト5未満には煌臨できないこと",
        )
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
            "SJ18-09(1): 爪鳥＆コスト5以上に煌臨できること",
        )
        assert(
            base.cardId === SJ18_09 && (base.kourinOrigins?.length ?? 0) === 1,
            "SJ18-09(1): 上のカードがSJ18-09になったこと",
        )
    }

    // (2) 単体での合体上限（Q18773）＋ 他の「ゲイル・フェニックス」への付与（Q18776）
    {
        const s = createGame()
        const ov = inst(SJ18_09, 1)
        const gale = inst(GALE_BASE, 1)
        s.players.p1.field.spirits.push(ov, gale)

        // SJ18-09 自身：異魔神1つ目→2つ目OK、異魔神+通常NG、通常1つ目→2つ目NG（Q18773）
        const im1 = inst(IMAJIN_1, 0)
        attachBrave(s, "p1", ov, im1, { slot: "left" })
        assert(canCombineBraveCount(s, "p1", ov, IMAJIN_2), "SJ18-09(2): 異魔神左合体中に異魔神2つ目（右）を合体できること")
        assert(!canCombineBraveCount(s, "p1", ov, NORMAL_BRAVE), "SJ18-09(2): Q18773 異魔神合体中に通常ブレイヴは合体できないこと")

        const ov2 = inst(SJ18_09, 1)
        s.players.p1.field.spirits = [ov2] // 単体にする
        const nb1 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", ov2, nb1)
        assert(!canCombineBraveCount(s, "p1", ov2, NORMAL_BRAVE), "SJ18-09(2): Q18773 単体では通常ブレイヴ2つと合体できないこと")

        // 他の「ゲイル・フェニックス」（Q18776）：通常2つOK、異魔神2つNG、異魔神+通常NG
        s.players.p1.field.spirits = [ov2, gale]
        const gNb1 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", gale, gNb1)
        assert(canCombineBraveCount(s, "p1", gale, NORMAL_BRAVE), "SJ18-09(2): 他のゲイル・フェニックスは通常ブレイヴ2つ目と合体できること")
        assert(!canCombineBraveCount(s, "p1", gale, IMAJIN_1), "SJ18-09(2): Q18776 通常合体中の他ゲイルに異魔神は合体できないこと")

        const gale2 = inst(GALE_BASE, 1)
        s.players.p1.field[fieldZoneOf(gale2.cardId)].push(gale2)
        const gIm1 = inst(IMAJIN_1, 0)
        attachBrave(s, "p1", gale2, gIm1, { slot: "left" })
        assert(!canCombineBraveCount(s, "p1", gale2, IMAJIN_2), "SJ18-09(2): Q18776 他のゲイル・フェニックスは異魔神2つと合体できないこと")

        // 名称に「ゲイル・フェニックス」を含まないスピリットには2つ合体が付与されない
        const other = inst(VANILLA, 1)
        s.players.p1.field[fieldZoneOf(other.cardId)].push(other)
        const oNb1 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", other, oNb1)
        assert(!canCombineBraveCount(s, "p1", other, NORMAL_BRAVE), "SJ18-09(2): ゲイル・フェニックス以外のスピリットには通常ブレイヴ2つ目不可")
    }

    // (3) Q18778: SJ18-09 が2体いるとき、異魔神2つ または 通常2つ のどちらか一方だけ合体できる
    {
        const s = createGame()
        const ovA = inst(SJ18_09, 1)
        const ovB = inst(SJ18_09, 1)
        s.players.p1.field.spirits.push(ovA, ovB)

        // 異魔神2つ（左右）はOK、3つ目・通常追加はNG
        const im1 = inst(IMAJIN_1, 0)
        attachBrave(s, "p1", ovA, im1, { slot: "left" })
        assert(canCombineBraveCount(s, "p1", ovA, IMAJIN_2), "SJ18-09(3): Q18778 2体並んでも異魔神2つ目OK")
        assert(!canCombineBraveCount(s, "p1", ovA, NORMAL_BRAVE), "SJ18-09(3): Q18778 異魔神1+通常1は不可")
        const im2 = inst(IMAJIN_2, 0)
        attachBrave(s, "p1", ovA, im2, { slot: "right" })
        assert(!canCombineBraveCount(s, "p1", ovA, IMAJIN_1), "SJ18-09(3): Q18778 異魔神2つ合体後は3つ目不可")
        assert(!canCombineBraveCount(s, "p1", ovA, NORMAL_BRAVE), "SJ18-09(3): Q18778 異魔神2つ合体後に通常ブレイヴ不可")

        // もう1体（ovB）で通常ブレイヴ2つはOK、通常1+異魔神1はNG、3つ目もNG
        const nb1 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", ovB, nb1)
        assert(canCombineBraveCount(s, "p1", ovB, NORMAL_BRAVE), "SJ18-09(3): Q18778 2体並べば通常ブレイヴ2つ目もOK")
        assert(!canCombineBraveCount(s, "p1", ovB, IMAJIN_1), "SJ18-09(3): Q18778 通常1+異魔神1は不可")
        const nb2 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", ovB, nb2)
        assert(!canCombineBraveCount(s, "p1", ovB, NORMAL_BRAVE), "SJ18-09(3): Q18778 通常2つ合体後は3つ目不可")
        assert(!canCombineBraveCount(s, "p1", ovB, IMAJIN_1), "SJ18-09(3): Q18778 通常2つ合体後に異魔神不可")
    }

    // (4) Q18782: 上限を失ったとき、持ち主が2つのうちどちらのブレイヴを分離するか選べる
    {
        const s = createGame()
        const ovA = inst(SJ18_09, 1)
        const ovB = inst(SJ18_09, 1)
        s.players.p1.field.spirits.push(ovA, ovB)
        const nb1 = inst(NORMAL_BRAVE, 0)
        const nb2 = inst(NORMAL_BRAVE, 0)
        attachBrave(s, "p1", ovA, nb1)
        attachBrave(s, "p1", ovA, nb2)
        assert((ovA.braveRefs?.length ?? 0) === 2, "SJ18-09(4): 通常ブレイヴ2つ合体中")

        // ovB が場を離れて通常2つ上限を失う（ovA 自身の異魔神左右上限だけでは通常2つは維持不可）
        s.players.p1.field.spirits = [ovA]
        separateBravesOverLimit(s)
        assert(
            s.pendingChoice !== null && s.pendingChoice.braveOverLimitDetach !== undefined && (s.pendingChoice.options?.length ?? 0) === 2,
            `SJ18-09(4): Q18782 分離するブレイヴを2択で選べること (choice=${JSON.stringify(s.pendingChoice?.options)})`,
        )
        // 1つ目（nb1）を選んで分離 → nb2 が合体したまま残る
        assert(
            handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null,
            "SJ18-09(4): 1つ目のブレイヴを選択して分離",
        )
        // 分離したブレイヴを残すかどうかの確認が出たらトラッシュへ（スキップ）
        if (s.pendingChoice) {
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "SJ18-09(4): 分離したブレイヴをトラッシュへ")
        }
        assert(
            ovA.braveRefs?.length === 1 && ovA.braveRefs[0]!.instanceId === nb2.instanceId,
            "SJ18-09(4): Q18782 選んだ1つ目が分離され、2つ目のブレイヴが合体したまま残ったこと",
        )
    }

    // (5) Lv2-3 アタック時 BP+5000 ＆ バトル終了時2コスト支払いで回復（Lv1では不発）
    {
        const s = createGame()
        const ov = inst(SJ18_09, 3) // Lv2: 素BP12000
        s.players.p1.field[fieldZoneOf(ov.cardId)].push(ov)
        s.players.p1.reserve = 3
        s.turn = 2
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: ov.instanceId }) === null, "SJ18-09(5): Lv2アタック宣言")
        assert(effectiveBp(s, "p1", ov) === 17000, `SJ18-09(5): アタック時BP+5000で17000になること (got=${effectiveBp(s, "p1", ov)})`)
        assert(handleAction(s, "p2", { type: "pass" }) === null, "SJ18-09(5): p2フラッシュパス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "SJ18-09(5): p1フラッシュパス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "SJ18-09(5): ライフ受け→バトル終了時確認")
        assert(s.pendingChoice !== null, "SJ18-09(5): バトル終了時2コスト回復の確認が出ること")
        resolveAll(s)
        assert(!ov.isRested, "SJ18-09(5): 2コスト支払って回復したこと")
        assert(s.players.p1.trashCores === 2, `SJ18-09(5): 2コストがトラッシュに支払われたこと (trashCores=${s.players.p1.trashCores})`)

        // Lv1 では BP+5000 もバトル終了時回復も起きない
        const s1 = createGame()
        const ov1 = inst(SJ18_09, 1) // Lv1: 素BP10000
        s1.players.p1.field[fieldZoneOf(ov1.cardId)].push(ov1)
        s1.players.p1.reserve = 3
        s1.turn = 2
        s1.turnPlayer = "p1"
        s1.phase = "attack"
        assert(handleAction(s1, "p1", { type: "attack", instanceId: ov1.instanceId }) === null, "SJ18-09(5): Lv1アタック宣言")
        assert(effectiveBp(s1, "p1", ov1) === 10000, "SJ18-09(5): Lv1ではBP+5000しないこと")
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "SJ18-09(5): Lv1 p2パス")
        assert(handleAction(s1, "p1", { type: "pass" }) === null, "SJ18-09(5): Lv1 p1パス")
        assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "SJ18-09(5): Lv1ライフ受け")
        assert(s1.pendingChoice === null && ov1.isRested, "SJ18-09(5): Lv1ではバトル終了時回復が起きないこと")
    }
}

console.log("✅ part2106: 全テスト通過")
