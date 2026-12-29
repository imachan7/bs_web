// smoke パート2174（SD53 u10：F5054-17 costMod alsoAccel/whileCombined/uniqueByName・F5054-18 destroyBpThresholdBonus nameContains/whileCombined・SD53-010/011/015）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    endTurn,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { handAbilityEffectiveCost } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { activatableAbility } from "../../shared/rules/activation"

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label?: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label ?? action.type}（err=${err}）`)
}

const TIERIA = "SD53-010" // ティエリア・アーデ（ブレイヴ／青／コスト3／パイロット）
const LOCKON = "SD53-011" // ロックオン・ストラトス［ニール・ディランディ］（ブレイヴ／青／コスト3／パイロット）
const TOMARANAI = "SD53-015" // トマラナイ（マジック／青／コスト4）
const KYRIOS = "SD53-001" // ガンダムキュリオス（スピリット／青／コスト3／MS・CB／【武力介入：4(2)】）
const DYNAMES = "SD53-003" // ガンダムデュナメス（スピリット／青／コスト3／MS・CB／召喚・アタック時コスト3以下破壊）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（マジック／赤／コスト4(2)）
const ACCEL_CARD = "BS37-004" // アクセル：コスト4(2)（赤・スピリット）
const PENTAGON = "BS14-082" // 五角形の砦（ネクサス／白／Lv2手札耐性）
const KOURIN_CARD = "BS40-008" // 煌臨：コスト3以上（赤・スピリット）
const COST6 = "BS01-020" // 翼刃竜スティラノドン（赤・コスト6）
const COST7 = "BS01-023" // 原始鳥フェニキオス（赤・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 仮カード（F5054-18 の境界・Q21678・Q21679・起動可否の確認用）
const TEST_OTHER_COST3 = "TEST2174-OTHER-COST3"
const TEST_DYNAMES_SELF_COST = "TEST2174-DYNAMES-SELFCOST"
const TEST_DYNAMES_ACCEL = "TEST2174-DYNAMES-ACCEL"
const TEST_DYNAMES_BURST = "TEST2174-DYNAMES-BURST"
const TEST_DYNAMES_ACTIVATED = "TEST2174-DYNAMES-ACTIVATED"

function registerFixtures(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_OTHER_COST3, {
        ...base,
        cardId: TEST_OTHER_COST3,
        name: "テスト別名スピリット",
        cost: 3,
        effects: [
            {
                id: `${TEST_OTHER_COST3}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 3 } } },
            },
        ],
    } as never)
    CARD_DB.set(TEST_DYNAMES_SELF_COST, {
        ...base,
        cardId: TEST_DYNAMES_SELF_COST,
        name: "テスト・デュナメス相対",
        cost: 3,
        effects: [
            {
                id: `${TEST_DYNAMES_SELF_COST}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxCostAsSelf: true } },
            },
        ],
    } as never)
    CARD_DB.set(TEST_DYNAMES_ACCEL, {
        ...base,
        cardId: TEST_DYNAMES_ACCEL,
        name: "テスト・デュナメスアクセル",
        cost: 5,
        flash: true,
        effects: [
            {
                id: `${TEST_DYNAMES_ACCEL}-e1`,
                kind: "handActivated",
                timing: "flash",
                cost: { pay: 3, reduction: [] },
                asSpiritEffect: true,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 3 } } },
                        { type: "settleDerived" },
                        { type: "redirectUsedMagic", to: "tegamoto" },
                    ],
                },
            },
        ],
    } as never)
    CARD_DB.set(TEST_DYNAMES_BURST, {
        ...base,
        cardId: TEST_DYNAMES_BURST,
        name: "テスト・デュナメスバースト",
        cost: 5,
        effects: [
            {
                id: `${TEST_DYNAMES_BURST}-e1`,
                kind: "burst",
                event: "anySpiritAttacked",
                subjectSide: "opponent",
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 3 } } },
            },
        ],
    } as never)
    CARD_DB.set(TEST_DYNAMES_ACTIVATED, {
        ...base,
        cardId: TEST_DYNAMES_ACTIVATED,
        name: "テスト・デュナメス起動",
        cost: 3,
        effects: [
            {
                id: `${TEST_DYNAMES_ACTIVATED}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                cost: { exhaustSelf: true },
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], cost: { max: 3 } } },
            },
        ],
    } as never)
}

registerFixtures()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIERIA).name === "ティエリア・アーデ" && getCard(TIERIA).braveKind === "pilot", "SD53-010 はパイロットブレイヴ")
    assert(getCard(LOCKON).name === "ロックオン・ストラトス［ニール・ディランディ］" && getCard(LOCKON).braveKind === "pilot", "SD53-011 はパイロットブレイヴ")
    assert(getCard(TOMARANAI).name === "トマラナイ" && getCard(TOMARANAI).type === "magic", "SD53-015 はマジック")
    assert(getCard(KYRIOS).name === "ガンダムキュリオス" && getCard(KYRIOS).cost === 3 && getCard(KYRIOS).family.includes("CB"), "SD53-001 はCBコスト3")
    assert(getCard(DYNAMES).name === "ガンダムデュナメス" && getCard(DYNAMES).family.includes("CB"), "SD53-003 はガンダムデュナメス")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).cost === 4, "BS01-117 はコスト4マジック")
    assert(getCard(ACCEL_CARD).type === "spirit" && getCard(ACCEL_CARD).effects.some((e) => e.kind === "handActivated"), "BS37-004 はアクセル持ちスピリット")
    assert(getCard(PENTAGON).name === "五角形の砦" && getCard(PENTAGON).type === "nexus", "BS14-082 は五角形の砦")
    assert(getCard(KOURIN_CARD).effects.some((e) => e.kind === "kourin"), "BS40-008 は煌臨持ち")
    assert(getCard(COST6).cost === 6 && getCard(COST7).cost === 7, "BS01-020 はコスト6、BS01-023 はコスト7")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, hostCores = 1): { host: ReturnType<typeof createInstance>; brave: ReturnType<typeof createInstance> } {
    const host = putSpirit(s, pid, hostCardId, hostCores)
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

function accelCostOf(s: GameState, pid: PlayerId, cardId: string): number {
    const c = getCard(cardId)
    const fx = c.effects.find((e): e is Extract<typeof e, { kind: "handActivated" }> => e.kind === "handActivated")!
    if (!("pay" in fx.cost)) throw new Error(`no pay cost on ${cardId}`)
    return handAbilityEffectiveCost(s, pid, fx.cost.pay, fx.cost.reduction, c, "hand", "accel")
}

console.log("=== 1. F5054-17 (SD53-010-e2): CBアタック中のみ相手マジック/アクセル+3、対象外・手札耐性・重複不可・画面/サーバー一致 ===")
{
    const s = game("tieria-costmod")
    // p1: 合体ホスト(DYNAMES + TIERIA) と 別のCBスピリット(KYRIOS) と 非CBスピリット(VANILLA)
    putCombined(s, "p1", DYNAMES, TIERIA, 1)
    const cbAttacker = putSpirit(s, "p1", KYRIOS, 1)
    const nonCbAttacker = putSpirit(s, "p1", VANILLA, 1)
    // p2: 手札にマジック・アクセル・武力介入・煌臨・バニラ、場に煌臨先(コスト3)
    const p2KourinTarget = putSpirit(s, "p2", KYRIOS, 1)
    enableSoulCore(s)
    s.players.p2.hand = [DOUBLE_DRAW, ACCEL_CARD, KYRIOS, KOURIN_CARD, VANILLA]
    s.players.p1.hand = [DOUBLE_DRAW, ACCEL_CARD]

    // メインステップ中は増えない
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "1a: メインステップ中は相手マジック+3されない")
    assert(accelCostOf(s, "p2", ACCEL_CARD) === 4, "1b: メインステップ中は相手アクセル+3されない")

    // アタックステップへ
    act(s, "p1", { type: "nextPhase" }, "アタックステップへ")
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "1c: アタック宣言前は+3されない")

    // 非CBスピリットでアタック → 増えない
    act(s, "p1", { type: "attack", instanceId: nonCbAttacker.instanceId }, "非CBでアタック")
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "1d: 非CBアタック中は+3されない")
    assert(accelCostOf(s, "p2", ACCEL_CARD) === 4, "1e: 非CBアタック中はアクセル+3されない")

    // バトルを終えてCBスピリット（合体ホストとは別個体）でアタック
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "pass" }, "p1パス")
    act(s, "p2", { type: "takeLife" }, "ライフ受け")
    act(s, "p1", { type: "attack", instanceId: cbAttacker.instanceId }, "CBスピリットでアタック")

    // 画面（viewFor）とサーバーの両方でコスト+3（4→7）
    const p2View = viewFor(s, { kind: "player", pid: "p2" })
    const magicViewCost = effectiveCost(p2View, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true)
    const accelViewCost = handAbilityEffectiveCost(p2View, "p2", 4, ["red", "red"], getCard(ACCEL_CARD), "hand", "accel")
    assert(magicViewCost === 7, `1f: CBアタック中、相手マジックは7（実際=${magicViewCost}）`)
    assert(accelViewCost === 7, `1g: CBアタック中、相手アクセルは7（実際=${accelViewCost}）`)
    const magicOpts = handUsageOptions(p2View, "p2", 0)
    const accelOpts = handUsageOptions(p2View, "p2", 1)
    assert(magicOpts.some((o) => o.kind === "magic" && o.timing === "flash" && o.cost === 7), "1h: 画面の選択肢(magic/flash)のコストも7")
    assert(accelOpts.some((o) => o.kind === "handAbility" && o.cost === 7), "1i: 画面の選択肢(handAbility)のコストも7")

    // 自分のマジック・アクセルは増えない（p1の場にVANILLA(赤シンボル1)がいるので赤コスト4(2)は軽減1で3）
    assert(effectiveCost(s, "p1", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 3, "1j: 自分のマジックは増えない（赤軽減1で3）")
    assert(accelCostOf(s, "p1", ACCEL_CARD) === 3, "1k: 自分のアクセルは増えない（赤軽減1で3）")

    // スピリット通常召喚・【武力介入】・《煌臨》は増えない
    assert(effectiveCost(s, "p2", getCard(ACCEL_CARD)) === getCard(ACCEL_CARD).cost, "1l: アクセル持ちスピリットの通常召喚コストは増えない")
    assert(effectiveCost(s, "p2", getCard(VANILLA)) === 1, "1m: 通常スピリット召喚コストは増えない")
    const buryokuOpts = handUsageOptions(p2View, "p2", 2)
    // p2の場にはKYRIOS(青シンボル1)がいるので【武力介入：4(2)】は 4 - 1 = 3
    const buryokuOpt = buryokuOpts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(buryokuOpt !== undefined && buryokuOpt.cost === 3, `1n: 【武力介入：4(2)】(青軽減1)はコスト3のまま（実際=${buryokuOpt?.cost}）`)
    const kourinOpts = handUsageOptions(p2View, "p2", 3)
    assert(kourinOpts.some((o) => o.kind === "kourin" && o.usable && o.cost === 0), "1o: 《煌臨》はコスト増加せず使用可能")

    // 2枚合体しても〔重複不可〕で +3 のまま（+6にならない）
    putCombined(s, "p1", DYNAMES, TIERIA, 1)
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 7, "1p: 2枚あっても〔重複不可〕でマジックは7のまま")
    assert(accelCostOf(s, "p2", ACCEL_CARD) === 7, "1q: 2枚あっても〔重複不可〕でアクセルは7のまま")

    // 手札耐性（五角形の砦Lv2）があるときは増えない（Q21672）
    const fort = createInstance(PENTAGON, s.turn, 1)
    s.players.p2.field.nexuses.push(fort)
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "1r: 手札耐性ありで相手マジックは4のまま")
    assert(accelCostOf(s, "p2", ACCEL_CARD) === 4, "1s: 手札耐性ありで相手アクセルは4のまま")

    // 手札耐性を外して、実際にサーバーでマジックとアクセルを支払って実消費コア=7を確認
    s.players.p2.field.nexuses = []
    refreshLevelAsOverrides(s)
    const resBeforeMagic = s.players.p2.reserve
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "相手がマジック使用")
    assert(resBeforeMagic - s.players.p2.reserve === 7, `1t: サーバーのマジック実支払いも7（消費=${resBeforeMagic - s.players.p2.reserve}）`)

    // p1パス → p2がアクセル使用（handIndex: 0 になっている）
    act(s, "p1", { type: "pass" }, "p1パス")
    const resBeforeAccel = s.players.p2.reserve
    const accelEffId = getCard(ACCEL_CARD).effects.find((e) => e.kind === "handActivated")!.id
    act(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: accelEffId }, "相手がアクセル使用")
    assert(resBeforeAccel - s.players.p2.reserve === 7, `1u: サーバーのアクセル実支払いも7（消費=${resBeforeAccel - s.players.p2.reserve}）`)

    // 《煌臨》も実際に実行できる（p2KourinTarget に重ねる）
    act(s, "p1", { type: "pass" }, "p1パス")
    const kourinIdx = s.players.p2.hand.indexOf(KOURIN_CARD)
    act(s, "p2", { type: "kourin", handIndex: kourinIdx, targetInstanceId: p2KourinTarget.instanceId }, "相手が煌臨")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KOURIN_CARD), "1v: 《煌臨》が問題なく実行できた")
}

console.log("=== 2. SD53-010 未合体時はコスト+3が働かない ===")
{
    const s = game("tieria-uncombined")
    putSpirit(s, "p1", TIERIA, 0) // スピリット状態（未合体）
    const cb = putSpirit(s, "p1", KYRIOS, 1)
    s.players.p2.hand = [DOUBLE_DRAW, ACCEL_CARD]
    act(s, "p1", { type: "nextPhase" }, "アタックステップへ")
    act(s, "p1", { type: "attack", instanceId: cb.instanceId }, "CBアタック")
    assert(effectiveCost(s, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "2a: 未合体時はマジック+3されない")
    assert(accelCostOf(s, "p2", ACCEL_CARD) === 4, "2b: 未合体時はアクセル+3されない")
}

console.log("=== 3. F5054-17 (SD53-015 トマラナイ): CB不在で不発・使用後CB離脱でも継続・手札耐性・次ターン消滅・フラッシュBP+3000 ===")
{
    // 3-1: CBがいないときにメイン使用 → 何も起きない
    const s1 = game("tomaranai-no-cb")
    putSpirit(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [TOMARANAI]
    s1.players.p2.hand = [DOUBLE_DRAW, ACCEL_CARD]
    act(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" }, "CB不在でトマラナイ使用")
    assert(effectiveCost(s1, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "3a: CB不在時はマジック+3されない")
    assert(accelCostOf(s1, "p2", ACCEL_CARD) === 4, "3b: CB不在時はアクセル+3されない")

    // 3-2: CBがいるときにメイン使用 → CB離脱後も継続・手札耐性で防ぐ・次ターン消滅
    const s2 = game("tomaranai-with-cb")
    const cb = putSpirit(s2, "p1", KYRIOS, 1)
    s2.players.p1.hand = [TOMARANAI]
    s2.players.p2.hand = [DOUBLE_DRAW, ACCEL_CARD]
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }, "CBありでトマラナイ使用")
    assert(effectiveCost(s2, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 7, "3c: トマラナイ使用後、相手マジックは7")
    assert(accelCostOf(s2, "p2", ACCEL_CARD) === 7, "3d: トマラナイ使用後、相手アクセルは7")

    // CBがいなくなってもターン中継続
    s2.players.p1.field.spirits = s2.players.p1.field.spirits.filter((x) => x.instanceId !== cb.instanceId)
    refreshLevelAsOverrides(s2)
    assert(effectiveCost(s2, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 7, "3e: CB離脱後も相手マジックは7のまま")
    assert(accelCostOf(s2, "p2", ACCEL_CARD) === 7, "3f: CB離脱後も相手アクセルは7のまま")

    // 手札耐性（Q26649）
    s2.players.p2.field.nexuses.push(createInstance(PENTAGON, s2.turn, 1))
    refreshLevelAsOverrides(s2)
    assert(effectiveCost(s2, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "3g: 手札耐性中はトマラナイの+3を受けない")
    assert(accelCostOf(s2, "p2", ACCEL_CARD) === 4, "3h: 手札耐性中はトマラナイのアクセル+3を受けない")
    s2.players.p2.field.nexuses = []
    refreshLevelAsOverrides(s2)

    // 次のターンには残らない
    endTurn(s2)
    assert(effectiveCost(s2, "p2", getCard(DOUBLE_DRAW), false, [], false, true, false, undefined, undefined, true) === 4, "3i: 次ターンはマジック+3が残らない")
    assert(accelCostOf(s2, "p2", ACCEL_CARD) === 4, "3j: 次ターンはアクセル+3が残らない")

    // 3-3: フラッシュ効果（BP+3000）
    const s3 = game("tomaranai-flash")
    const sp = putSpirit(s3, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s3, "p1", sp)
    s3.players.p1.hand = [TOMARANAI]
    act(s3, "p1", { type: "nextPhase" }, "アタックステップへ")
    act(s3, "p1", { type: "attack", instanceId: sp.instanceId }, "アタック")
    act(s3, "p2", { type: "pass" }, "p2パス")
    act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "トマラナイをフラッシュ使用")
    assert(effectiveBp(s3, "p1", sp) === bpBefore + 3000, `3k: フラッシュ効果でBP+3000（前=${bpBefore}, 後=${effectiveBp(s3, "p1", sp)}）`)
}

console.log("=== 4. F5054-18 (SD53-011-e2): デュナメスのコスト破壊上限+3（解決・起動可否・アクセル・バースト・対象外） ===")
{
    // 4-1: 合体中 → コスト6破壊可・コスト7破壊不可
    const s1 = game("lockon-dynames-6")
    putCombined(s1, "p1", KYRIOS, LOCKON, 1)
    const dyn = putSpirit(s1, "p1", DYNAMES, 1)
    const opp6 = putSpirit(s1, "p2", COST6, 1)
    fireSummonTrigger(s1, "p1", dyn)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "4a: デュナメスのコスト3以下破壊でコスト6を破壊できる")

    const s2 = game("lockon-dynames-7")
    putCombined(s2, "p1", KYRIOS, LOCKON, 1)
    const dyn2 = putSpirit(s2, "p1", DYNAMES, 1)
    const opp7 = putSpirit(s2, "p2", COST7, 1)
    fireSummonTrigger(s2, "p1", dyn2)
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "4b: コスト7は破壊できない")

    // 4-2: 名前が違うスピリットには乗らない
    const s3 = game("lockon-other-name")
    putCombined(s3, "p1", KYRIOS, LOCKON, 1)
    const other = putSpirit(s3, "p1", TEST_OTHER_COST3, 1)
    const opp6b = putSpirit(s3, "p2", COST6, 1)
    fireSummonTrigger(s3, "p1", other)
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === opp6b.instanceId), "4c: デュナメス以外のスピリットには上限+3が乗らない")

    // 4-3: 「このスピリットのコスト以下」（数値指定でない上限）には乗らない（Q21678）
    const s4 = game("lockon-self-cost")
    putCombined(s4, "p1", KYRIOS, LOCKON, 1)
    const selfCostSp = putSpirit(s4, "p1", TEST_DYNAMES_SELF_COST, 1)
    const opp6c = putSpirit(s4, "p2", COST6, 1)
    fireSummonTrigger(s4, "p1", selfCostSp)
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === opp6c.instanceId), "4d: 「このスピリットのコスト以下」には乗らない")

    // 4-4: 合体していないとき（スピリット状態）は乗らない
    const s5 = game("lockon-uncombined")
    putSpirit(s5, "p1", LOCKON, 0)
    const dyn5 = putSpirit(s5, "p1", DYNAMES, 1)
    const opp6d = putSpirit(s5, "p2", COST6, 1)
    fireSummonTrigger(s5, "p1", dyn5)
    assert(s5.players.p2.field.spirits.some((x) => x.instanceId === opp6d.instanceId), "4e: ロックオン未合体時はコスト6を破壊できない")

    // 4-5: Q21679 デュナメス名スピリットカードの【アクセル】にも乗る
    const s6 = game("lockon-accel")
    putCombined(s6, "p1", KYRIOS, LOCKON, 1)
    const attacker = putSpirit(s6, "p1", VANILLA, 1)
    const opp6e = putSpirit(s6, "p2", COST6, 1)
    const opp7e = putSpirit(s6, "p2", COST7, 1)
    s6.players.p1.hand = [TEST_DYNAMES_ACCEL]
    act(s6, "p1", { type: "nextPhase" }, "アタックステップへ")
    act(s6, "p1", { type: "attack", instanceId: attacker.instanceId }, "アタック")
    act(s6, "p2", { type: "pass" }, "p2パス")
    act(s6, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${TEST_DYNAMES_ACCEL}-e1` }, "デュナメスアクセル使用")
    assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === opp6e.instanceId), "4f: デュナメスアクセルでコスト6を破壊できる")
    assert(s6.players.p2.field.spirits.some((x) => x.instanceId === opp7e.instanceId), "4g: デュナメスアクセルでコスト7は破壊できない")

    // 4-6: Q21679 デュナメス名スピリットカードのバースト効果にも乗る
    const s7 = game("lockon-burst")
    putCombined(s7, "p1", KYRIOS, LOCKON, 1)
    placeBurst(s7, "p1", TEST_DYNAMES_BURST)
    const opp6f = putSpirit(s7, "p2", COST6, 1)
    endTurn(s7) // p2ターンへ
    act(s7, "p2", { type: "nextPhase" }, "p2アタックステップへ")
    act(s7, "p2", { type: "attack", instanceId: opp6f.instanceId }, "p2コスト6がアタック→バースト発動")
    assert(!s7.players.p2.field.spirits.some((x) => x.instanceId === opp6f.instanceId), "4h: デュナメスバーストでコスト6を破壊できる")

    // 4-7: 起動可否（activatableAbility）も同じ上限を見る
    const s8 = game("lockon-activated")
    putCombined(s8, "p1", KYRIOS, LOCKON, 1)
    const actSp = putSpirit(s8, "p1", TEST_DYNAMES_ACTIVATED, 1)
    putSpirit(s8, "p2", COST7, 1)
    assert(activatableAbility(s8, "p1", actSp) === null, "4i: コスト7だけのときは起動不可")
    putSpirit(s8, "p2", COST6, 1)
    assert(activatableAbility(s8, "p1", actSp) !== null, "4j: コスト6がいれば起動可能")
}

console.log("=== 5. SD53-010・011 パイロット種別と召喚時効果（実行＋任意を断った場面） ===")
{
    for (const [label, cardId] of [["SD53-010", TIERIA], ["SD53-011", LOCKON]] as const) {
        // 5-1: 召喚時効果を実行（2枚ドロー→1枚破棄→CBコスト3青スピリットを1コスト召喚）
        const s = game(`summon-yes-${label}`, true)
        s.players.p1.hand = [cardId, KYRIOS]
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        act(s, "p1", { type: "summon", handIndex: 0, cores: 0 }, `${label}をコア0で召喚`)
        // 1) 召喚時効果を使うか → はい
        assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) > 0, `${label}: 召喚時の任意確認が出る`)
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "ドローする")
        // 2) 手札1枚破棄の選択 → VANILLA を破棄
        assert(s.pendingChoice !== null && (s.pendingChoice.cardIndices?.length ?? 0) > 0, `${label}: 手札破棄選択が出る`)
        const discardIdx = s.players.p1.hand.indexOf(VANILLA)
        act(s, "p1", { type: "resolveChoice", cardIndex: discardIdx }, "VANILLAを破棄")
        // 3) CBコスト3青スピリット召喚の任意確認 → はい
        assert(s.pendingChoice !== null, `${label}: 1コスト召喚の選択が出る`)
        const resBefore = s.players.p1.reserve
        for (let step = 0; step < 10 && s.pendingChoice; step++) {
            const pc = s.pendingChoice
            if (pc.options && pc.options.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }, "選択を進める")
            } else if (pc.cardIndices && pc.cardIndices.length > 0) {
                const kyIdx = s.players.p1.hand.indexOf(KYRIOS)
                act(s, pc.pid, { type: "resolveChoice", cardIndex: kyIdx >= 0 ? kyIdx : pc.cardIndices[0]! }, "KYRIOSを選ぶ")
            } else if (pc.candidates.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }, "対象を選ぶ")
            } else {
                break
            }
        }
        assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KYRIOS), `${label}: KYRIOSを1コストで召喚できた`)
        assert(resBefore - s.players.p1.reserve >= 1, `${label}: 1コスト支払われた`)

        // パイロット種別：スピリット状態でアタック不可
        const pilotInst = s.players.p1.field.spirits.find((sp) => sp.cardId === cardId)!
        act(s, "p1", { type: "nextPhase" }, "アタックステップへ")
        const err = handleAction(s, "p1", { type: "attack", instanceId: pilotInst.instanceId })
        assert(err !== null, `${label}: パイロットはスピリット状態でアタックできない`)

        // 5-2: 任意を断った場面（ドローしない → 破棄も召喚も起きない）
        const sNo = game(`summon-no-${label}`, true)
        sNo.players.p1.hand = [cardId, KYRIOS]
        sNo.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        act(sNo, "p1", { type: "summon", handIndex: 0, cores: 0 }, `${label}を召喚(断る)`)
        assert(sNo.pendingChoice !== null && sNo.pendingChoice.optional === true, `${label}(断る): 召喚時の任意確認が出る`)
        act(sNo, "p1", { type: "resolveChoice" }, "ドローを断る")
        assert(sNo.pendingChoice === null, `${label}(断る): 後続の破棄も召喚も出ない`)
        assert(sNo.players.p1.hand.length === 1 && sNo.players.p1.hand[0] === KYRIOS, `${label}(断る): 手札は変わらない`)
        assert(sNo.players.p1.deck.length === 3, `${label}(断る): 山札も減らない`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2174）")
