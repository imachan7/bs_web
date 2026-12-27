// smoke パート2098（CB06 u04 部品待ち10枚＋不足部品 FCB06-3/6/7/8/9/10/11/12/13/14）
// 設計参照: docs/design/CB06_PARTS.md / docs/design/CB06_PLAN.md / docs/design/CB06_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    resolveAction,
    summary,
} from "./helpers"
import type { GameState } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB, currentLevel, getCard } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { attachBrave } from "../../server/src/logic/brave"
import { summonMinCores } from "../../shared/rules/summonLevelCost"

const FAIZ_ACCEL = "CB06-010"
const CROCODILE = "CB06-019"
const NIGHT_ROGUE = "CB06-028"
const ROGUE = "CB06-033"
const ARCH_ORPH = "CB06-039"
const CRONUS = "CB06-040"
const GEMDEUS = "CB06-041"
const EVOL_BH = "CB06-043"
const GENM_X0 = "CB06-065"
const KUROTO = "CB06-CP02"

// テスト用ダミーカード
const D_FAIZ = "ZTEST2098-FAIZ"
const D_ORPH = "ZTEST2098-ORPH"
const D_KAMEN_C3 = "ZTEST2098-KAMEN-C3"
const D_KAMEN_C4 = "ZTEST2098-KAMEN-C4"
const D_KAMEN_C5 = "ZTEST2098-KAMEN-C5"
const D_NON_KAMEN_C3 = "ZTEST2098-NK-C3"
const D_OPP_BP3000 = "ZTEST2098-OPP-3K"
const D_OPP_BP4000 = "ZTEST2098-OPP-4K"
const D_OPP_BP15000 = "ZTEST2098-OPP-15K"
const D_OPP_BP25000 = "ZTEST2098-OPP-25K"
const D_OPP_COST9 = "ZTEST2098-OPP-C9"
const D_OPP_ONDESTROY = "ZTEST2098-OPP-OD"
const D_OPP_ULT = "ZTEST2098-OPP-ULT"
const D_BRAVE = "ZTEST2098-BRAVE"

function registerDummies(): void {
    const mkSpirit = (
        cardId: string,
        name: string,
        overrides: {
            colors?: CardData["colors"]
            cost?: number
            reduction?: CardData["reduction"]
            family?: string[]
            levels?: CardData["levels"]
            symbol?: CardData["symbol"]
            flash?: boolean
            effects?: CardData["effects"]
        } = {},
    ): CardData => ({
        cardId,
        name,
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...overrides,
    })
    CARD_DB.set(D_FAIZ, mkSpirit(D_FAIZ, "テストファイズ", { cost: 4, family: ["仮面"], levels: [{ level: 1, cores: 1, bp: 4000 }] }))
    CARD_DB.set(D_ORPH, mkSpirit(D_ORPH, "テストオルフェノク", { colors: ["purple"], cost: 4, reduction: ["purple"], family: ["冥主"], symbol: ["purple"] }))
    CARD_DB.set(D_KAMEN_C3, mkSpirit(D_KAMEN_C3, "テスト仮面C3", { cost: 3, family: ["仮面"] }))
    CARD_DB.set(D_KAMEN_C4, mkSpirit(D_KAMEN_C4, "テスト仮面C4", { cost: 4, family: ["仮面"] }))
    CARD_DB.set(D_KAMEN_C5, mkSpirit(D_KAMEN_C5, "テスト仮面C5", { cost: 5, family: ["仮面"] }))
    CARD_DB.set(D_NON_KAMEN_C3, mkSpirit(D_NON_KAMEN_C3, "テスト非仮面C3", { cost: 3, family: ["古竜"] }))
    CARD_DB.set(D_OPP_BP3000, mkSpirit(D_OPP_BP3000, "相手BP3000", { cost: 3, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 3000 }] }))
    CARD_DB.set(D_OPP_BP4000, mkSpirit(D_OPP_BP4000, "相手BP4000", { cost: 4, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 4000 }] }))
    CARD_DB.set(D_OPP_BP15000, mkSpirit(D_OPP_BP15000, "相手BP15000", { cost: 6, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 15000 }] }))
    CARD_DB.set(D_OPP_BP25000, mkSpirit(D_OPP_BP25000, "相手BP25000", { cost: 8, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 25000 }] }))
    CARD_DB.set(D_OPP_COST9, mkSpirit(D_OPP_COST9, "相手コスト9", { cost: 9, family: ["古竜"], levels: [{ level: 1, cores: 1, bp: 9000 }] }))
    CARD_DB.set(D_OPP_ONDESTROY, mkSpirit(D_OPP_ONDESTROY, "相手破壊時ドロー", {
        cost: 3,
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [{ id: "ZTEST2098-OD-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    }))
    CARD_DB.set(D_OPP_ULT, {
        cardId: D_OPP_ULT,
        name: "相手アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: ["red"],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_BRAVE, {
        cardId: D_BRAVE,
        name: "テストブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["剣刃"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 1 },
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

registerDummies()

function freshGame(seed: string, phase: GameState["phase"] = "attack", turnPlayer: "p1" | "p2" = "p1"): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p1.field.combinedBraves = []
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    s.players.p1.excludedCards = []
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p2.field.combinedBraves = []
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    s.players.p2.excludedCards = []
    s.players.p2.reserve = 10
    s.players.p2.trashCores = 0
    return s
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err ?? ""}`)
}

function openP1Flash(s: GameState, attackerInstanceId: string): void {
    ok(handleAction(s, "p1", { type: "attack", instanceId: attackerInstanceId }), "フラッシュ用のアタック宣言")
    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        ok(handleAction(s, "p2", { type: "pass" }), "p2 フラッシュパス")
    }
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 12 && s.battle !== null; i++) {
        if (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "バトル中フラッシュパス")
        else ok(handleAction(s, "p2", { type: "takeLife" }), "ライフ受け")
    }
}

console.log("=== 1. CB06-010 仮面ライダーファイズ アクセルフォーム ［2］（FCB06-3 whileEntry/requireSelfEntryActive） ===")
{
    // 動く場面: e1 チェンジで BP合計7000破壊＋ファイズと入れ替え、e2 Lv2フラッシュ起動でBP20000以下ブロック不可＋バトル終了時手札戻り
    const s = freshGame("faiz-ok", "attack", "p1")
    const faizBase = createInstance(D_FAIZ, s.turn, 3)
    s.players.p1.field.spirits.push(faizBase)
    s.players.p1.hand = [FAIZ_ACCEL]
    const o1 = createInstance(D_OPP_BP3000, s.turn, 1)
    const o2 = createInstance(D_OPP_BP4000, s.turn, 1)
    const oBig = createInstance(D_OPP_BP15000, s.turn, 1)
    s.players.p2.field.spirits.push(o1, o2, oBig)

    openP1Flash(s, faizBase.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-010-e1", paySources: [] }), "CB06-010-e1 チェンジ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === o1.instanceId || sp.instanceId === o2.instanceId), "CB06-010-e1: BP合計7000(3000+4000)を破壊")
    const accel = s.players.p1.field.spirits.find((sp) => sp.cardId === FAIZ_ACCEL)
    assert(accel !== undefined && !accel.isRested, "CB06-010-e1: ファイズと回復状態で入れ替え")

    // e2: Lv2(コア3)アタック中フラッシュで発動 → BP15000(<=20000)はブロック不可、バトル終了時手札に戻る
    if (s.isFlashTiming && s.priorityPlayer === "p2") ok(handleAction(s, "p2", { type: "pass" }), "p2 優先権パス")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: accel!.instanceId, effectId: "CB06-010-e2" }), "CB06-010-e2 発動")
    // 優先権を双方パスしてブロック宣言へ
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oBig.instanceId })
    assert(blockErr !== null, "CB06-010-e2: BP20000以下の相手スピリットはブロックできない")
    finishBattle(s)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === accel!.instanceId), "CB06-010-e2: バトル終了時にフィールドから離れる")
    assert(s.players.p1.hand.includes(FAIZ_ACCEL), "CB06-010-e2: バトル終了時に手札に戻る")
}
{
    // 動かない場面: FCB06-3 (Q13287・Q13288) 発動後にコアが減ってLv1になったら、ブロック不可もバトル終了時手札戻りも効かない
    const s = freshGame("faiz-lv1", "attack", "p1")
    const accel = createInstance(FAIZ_ACCEL, s.turn, 3) // Lv2
    s.players.p1.field.spirits.push(accel)
    const oBig = createInstance(D_OPP_BP15000, s.turn, 1)
    s.players.p2.field.spirits.push(oBig)

    openP1Flash(s, accel.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: accel.instanceId, effectId: "CB06-010-e2" }), "CB06-010-e2 発動(Lv1降格テスト)")
    // バトル中にコアが1個(Lv1)へ減少
    accel.cores = 1
    refreshLevelAsOverrides(s)
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス(Lv1降格後)")
    // Lv1なのでブロック不可が解除され、oBig でブロック可能（ここではライフ受けでバトル終了させ、手札に戻らないことも確認）
    // まずブロック不可が解除されていることを確認するため、別バトルではなくライフ受け前にブロック試行せず別テストで確認する
    const blockOk = handleAction(s, "p2", { type: "block", instanceId: oBig.instanceId })
    assert(blockOk === null, `FCB06-3 (Q13287): Lv1になったらBP20000以下でもブロックできる (err=${blockOk})`)
    // 別ケースでライフ受けしてバトル終了時に手札に戻らないことを確認
    const s2 = freshGame("faiz-lv1-end", "attack", "p1")
    const accel2 = createInstance(FAIZ_ACCEL, s2.turn, 3)
    s2.players.p1.field.spirits.push(accel2)
    openP1Flash(s2, accel2.instanceId)
    ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: accel2.instanceId, effectId: "CB06-010-e2" }), "CB06-010-e2 発動(終了時Lv1テスト)")
    accel2.cores = 1
    refreshLevelAsOverrides(s2)
    finishBattle(s2)
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === accel2.instanceId), "FCB06-3 (Q13288): バトル終了時にLv1なら手札に戻らない")
    assert(!s2.players.p1.hand.includes(FAIZ_ACCEL), "FCB06-3 (Q13288): 手札に増えない")
}

console.log("=== 2. CB06-019 クロコダイルオルフェノク 凶暴態（FCB06-6 limit per:turn count:2＋手札保護） ===")
{
    // 動く場面: e1 手札保護（相手効果で破棄されない）、e2 相手による破壊でターンに2回まで残り Lv+1（Lv1→Lv2→Lv3）
    const s = freshGame("croc-ok", "main", "p2")
    const croc = createInstance(CROCODILE, s.turn, 1) // Lv1
    s.players.p1.field.spirits.push(croc)
    s.players.p1.hand = [D_KAMEN_C3]

    // e1: 相手の手札破棄効果を受けない
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === D_KAMEN_C3, "CB06-019-e1: 自分の手札は相手の効果を受けない")

    // e2: 1回目の相手破壊 → 同じ状態（回復）で残り、Lv1→Lv2
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === croc.instanceId), "CB06-019-e2: 1回目の破壊で場に残る")
    assert(!croc.isRested, "CB06-019-e2: 同じ状態（回復）で残る")
    assert(currentLevel(croc).level === 2, `CB06-019-e2: 1回目残存後 Lv+1 で Lv2 (got ${currentLevel(croc).level})`)

    // e2: 2回目の相手破壊 → もう一度残り、Lv2→Lv3
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === croc.instanceId), "CB06-019-e2: 2回目の破壊でも場に残る")
    assert(currentLevel(croc).level === 3, `CB06-019-e2: 2回目残存後 Lv+1 で Lv3 (got ${currentLevel(croc).level})`)

    // 動かない場面: 同ターン3回目の相手破壊では残れない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === croc.instanceId), "FCB06-6 (CB06-019-e2): 同ターン3回目の破壊では残れない")
}
{
    // 動かない場面: 自分の効果による破壊では残れない
    const s = freshGame("croc-own", "main", "p1")
    const croc = createInstance(CROCODILE, s.turn, 1)
    s.players.p1.field.spirits.push(croc)
    resolveAction(s, "p1", null, { type: "destroy", side: "own", count: 1 }, undefined, ["purple"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === croc.instanceId), "CB06-019-e2: 自分の効果による破壊では残れない")
}

console.log("=== 3. CB06-028 ナイトローグ（FCB06-7 costEqualsLastDestroyedPlus＋アタック時疲労破壊） ===")
{
    // 動く場面: e1 召喚時に合体していない自コスト3を破壊 → トラッシュのコスト4(+1)を無償召喚、e2 Lv2アタック時で疲労相手破壊
    const s = freshGame("nrogue-ok", "main", "p1")
    const sacrifice = createInstance(D_KAMEN_C3, s.turn, 1) // コスト3
    s.players.p1.field.spirits.push(sacrifice)
    s.players.p1.hand = [NIGHT_ROGUE]
    s.players.p1.trashCards = [D_KAMEN_C3, D_KAMEN_C4, D_KAMEN_C5]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }), "CB06-028 召喚(Lv2)")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sacrifice.instanceId), "CB06-028-e1: 合体していない自スピリットを破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_KAMEN_C4), "FCB06-7 (CB06-028-e1): 破壊したコスト3+1=コスト4を無償召喚")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === D_KAMEN_C5), "FCB06-7 (CB06-028-e1): コスト5は召喚されない")

    // e2: Lv2アタック時、疲労状態の相手スピリット1体を破壊（回復状態は破壊されない）
    s.phase = "attack"
    const nr = s.players.p1.field.spirits.find((sp) => sp.cardId === NIGHT_ROGUE)!
    const oppRested = createInstance(D_OPP_BP4000, s.turn, 1)
    oppRested.isRested = true
    const oppFresh = createInstance(D_OPP_BP3000, s.turn, 1)
    s.players.p2.field.spirits.push(oppRested, oppFresh)
    ok(handleAction(s, "p1", { type: "attack", instanceId: nr.instanceId }), "CB06-028-e2 アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB06-028-e2: 疲労状態の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "CB06-028-e2: 回復状態の相手スピリットは破壊されない")
}
{
    // 動かない場面: 合体している自スピリットしかいない場合は破壊できず、コスト+1の蘇生も起きない
    const s = freshGame("nrogue-combined", "main", "p1")
    const host = createInstance(D_KAMEN_C3, s.turn, 1)
    const brv = createInstance(D_BRAVE, s.turn, 1)
    s.players.p1.field.spirits.push(host)
    attachBrave(s, "p1", host, brv)
    s.players.p1.hand = [NIGHT_ROGUE]
    s.players.p1.trashCards = [D_KAMEN_C4]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "CB06-028 召喚(合体のみ)")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "CB06-028-e1: 合体中の自スピリットは破壊できない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === D_KAMEN_C4), "CB06-028-e1: 破壊できなければトラッシュから召喚されない")
}

console.log("=== 4. CB06-033 仮面ライダーローグ（noBpCompareDestroy＋疲労耐性＋FCB06-8 designatedBlockerOnly） ===")
{
    // 動く場面: e1 BP比べで破壊されない、e2 相手効果で疲労しない
    const s = freshGame("rogue-e1e2", "attack", "p1")
    const rogue = createInstance(ROGUE, s.turn, 1) // Lv1 BP4000
    s.players.p1.field.spirits.push(rogue)
    const oppBig = createInstance(D_OPP_BP15000, s.turn, 1)
    s.players.p2.field.spirits.push(oppBig)

    // e2: アタックステップ中、相手効果で疲労しない
    resolveAction(s, "p2", null, { type: "exhaust", count: 1 }, undefined, ["green"], "spirit")
    assert(!rogue.isRested, "CB06-033-e2: アタックステップ中は相手の効果で疲労しない")

    // e1: アタックしてBP15000にブロックされてもBP比べでは破壊されない
    ok(handleAction(s, "p1", { type: "attack", instanceId: rogue.instanceId }), "CB06-033 アタック")
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス(前)")
    ok(handleAction(s, "p2", { type: "block", instanceId: oppBig.instanceId }), "相手BP15000ブロック")
    while (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス(後)")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === rogue.instanceId), "CB06-033-e1: BP比べで負けても破壊されない")

    // 動かない場面: 効果による破壊は防がない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === rogue.instanceId), "CB06-033-e1: 効果による破壊は通常どおり破壊される")
}
{
    // 動く場面: e3 Lv2指定アタックで相手破壊時、ソウルコア以外のコアはボイドへ、ソウルコアはリザーブへ
    const s = freshGame("rogue-e3-ok", "attack", "p1")
    enableSoulCore(s)
    const rogue = createInstance(ROGUE, s.turn, 3) // Lv2 BP6000
    s.players.p1.field.spirits.push(rogue)
    const oppTarget = createInstance(D_OPP_BP3000, s.turn, 3) // 通常コア2 + ソウルコア1 = 計3コア
    oppTarget.isRested = true
    s.players.p2.field.spirits.push(oppTarget)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppTarget.instanceId }
    s.players.p2.reserve = 0

    ok(handleAction(s, "p1", { type: "attack", instanceId: rogue.instanceId }), "CB06-033-e3 指定アタック")
    while (s.battle !== null) {
        if (s.isFlashTiming) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "指定アタック中フラッシュパス")
        else break
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "CB06-033-e3: 指定アタック先をBP比べで破壊")
    assert(s.players.p2.reserve === 1, `FCB06-8 (CB06-033-e3): 通常コア2個はボイドへ行き、ソウルコア1個のみリザーブへ戻る (got ${s.players.p2.reserve})`)
    const soulAfter = s.players.p2.soulCore as { zone: string } | null
    assert(soulAfter?.zone === "reserve", `FCB06-8 (CB06-033-e3): ソウルコアはリザーブへ戻る (got ${soulAfter?.zone})`)
}
{
    // 動かない場面: 指定アタック先がバトル中に消滅した場合はボイド送り対象外（リザーブへ）
    const s = freshGame("rogue-e3-vanish", "attack", "p1")
    const rogue = createInstance(ROGUE, s.turn, 3)
    s.players.p1.field.spirits.push(rogue)
    const oppTarget = createInstance(D_OPP_BP3000, s.turn, 2)
    oppTarget.isRested = true
    s.players.p2.field.spirits.push(oppTarget)
    s.players.p2.reserve = 0

    ok(handleAction(s, "p1", { type: "attack", instanceId: rogue.instanceId }), "CB06-033-e3 指定アタック(消滅テスト)")
    resolveAction(s, "p1", rogue, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2, filter: { kinds: ["spirit"] } }, undefined, ["purple"], "spirit")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "CB06-033-e3: 相手スピリットが消滅")
    assert(s.players.p2.reserve === 2, `FCB06-8 (CB06-033-e3): 消滅したときはボイドではなくリザーブへ (got ${s.players.p2.reserve})`)
}

console.log("=== 5. CB06-039 アークオルフェノク（《煌臨：「オルフェノク」》＋消滅ドロー＋FCB06-9 nameExcludes） ===")
{
    // 動く場面: e1 オルフェノクへ煌臨、e2 相手全スピリットから1コアずつトラッシュ→消滅1体につき1ドロー、e3 他オルフェノクのLv1コスト0
    const s = freshGame("arch-ok", "attack", "p1")
    enableSoulCore(s)
    const orph1 = createInstance(D_ORPH, s.turn, 1)
    const orph2 = createInstance(D_ORPH, s.turn, 1)
    const nonOrph = createInstance(D_KAMEN_C3, s.turn, 1)
    s.players.p1.field.spirits.push(orph1, orph2, nonOrph)
    s.players.p1.hand = [ARCH_ORPH]
    s.players.p1.soulCore = { zone: "reserve" }

    const opp1 = createInstance(D_OPP_BP3000, s.turn, 1) // 消滅する
    const opp2 = createInstance(D_OPP_BP4000, s.turn, 2) // 残り1コアで生存
    s.players.p2.field.spirits.push(opp1, opp2)

    openP1Flash(s, orph2.instanceId)
    const handBefore = s.players.p1.hand.length - 1 // 煌臨で1枚減る分
    // 動かない場面: 非オルフェノクには煌臨できない
    const badKourin = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonOrph.instanceId })
    assert(badKourin !== null, "CB06-039-e1: 非オルフェノクには煌臨できない")

    // オルフェノクへ煌臨
    ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: orph1.instanceId }), "CB06-039-e1 オルフェノクへ煌臨")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB06-039-e2: コア1の相手が消滅")
    assert(opp2.cores === 1, `CB06-039-e2: コア2の相手は残り1個 (got ${opp2.cores})`)
    assert(s.players.p1.hand.length === handBefore + 1, `CB06-039-e2: 消滅した1体につき1ドロー (got ${s.players.p1.hand.length - handBefore})`)

    // e3: 他のオルフェノクはLv1コスト0、アークオルフェノク自身と非オルフェノクは1のまま
    refreshLevelAsOverrides(s)
    assert(summonMinCores(s, "p1", getCard(D_ORPH)) === 0, "FCB06-9 (CB06-039-e3): 他のオルフェノクのLv1コストは0")
    assert(summonMinCores(s, "p1", getCard(ARCH_ORPH)) === 1, "FCB06-9 (CB06-039-e3): アークオルフェノク自身のLv1コストは0にならない")
    assert(summonMinCores(s, "p1", getCard(D_KAMEN_C3)) === 1, "FCB06-9 (CB06-039-e3): 非オルフェノクのLv1コストは0にならない")
}

console.log("=== 6. CB06-040 仮面ライダークロノス クロニクルゲーマー（FCB06-10 timed coresProtected＋e2破壊時無効・回復） ===")
{
    // 動く場面: e1 召喚時で回復相手Aを疲労→次相手リフレッシュで回復不可＆次自分スタートまでコア除去不可（既疲労Bは対象外）
    const s = freshGame("cronus-ok", "main", "p1")
    const oppA = createInstance(D_OPP_BP4000, s.turn, 2)
    const oppB = createInstance(D_OPP_BP3000, s.turn, 2)
    oppB.isRested = true // 既に疲労済み
    s.players.p2.field.spirits.push(oppA, oppB)
    s.players.p1.hand = [CRONUS]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }), "CB06-040 召喚(Lv2)")
    assert(oppA.isRested, "CB06-040-e1: 相手の回復スピリットAが疲労")
    // 効果によるコア除去も防ぐ（Aは守られ、元々疲労していたBからは取り除ける）
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "all", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["purple"], "spirit")
    assert(oppA.cores === 2, `FCB06-10 (CB06-040-e1): Aのコアは効果で取り除けない (got ${oppA.cores})`)
    assert(oppB.cores === 1, `FCB06-10 (CB06-040-e1): 元々疲労していたBのコアは取り除ける (got ${oppB.cores})`)

    // 相手ターンへ進めてリフレッシュステップを通過 → Aは回復せず、Bは回復する
    ok(handleAction(s, "p1", { type: "nextPhase" }), "p1 attackへ")
    ok(handleAction(s, "p1", { type: "endTurn" }), "p1 end→p2ターンへ")
    assert(oppA.isRested, "CB06-040-e1: 次の相手リフレッシュステップでAは回復しない")
    assert(!oppB.isRested, "CB06-040-e1: 元々疲労していたBは回復する")
    const moveErr = handleAction(s, "p2", { type: "moveCore", instanceId: oppA.instanceId, direction: "remove" })
    assert(moveErr !== null, "FCB06-10 (CB06-040-e1): 相手ターンメインでもAからコアを移動できない")

    // 動かない場面: 次の自分のスタートステップまで進むとコア保護が切れる
    ok(handleAction(s, "p2", { type: "nextPhase" }), "p2 attackへ")
    ok(handleAction(s, "p2", { type: "endTurn" }), "p2 end→p1次のターンへ")
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["purple"], "spirit")
    assert(oppA.cores === 1, `FCB06-10 (CB06-040-e1): 次の自分のスタートステップ後はAからコアを取り除ける (got ${oppA.cores})`)
}
{
    // e2: Lv2アタック時で疲労状態の破壊時効果持ちを破壊→回復＆相手の破壊時効果不発、Lv1では不発
    const s = freshGame("cronus-e2", "attack", "p1")
    const cronus = createInstance(CRONUS, s.turn, 3) // Lv2
    s.players.p1.field.spirits.push(cronus)
    const oppOd = createInstance(D_OPP_ONDESTROY, s.turn, 1)
    oppOd.isRested = true
    s.players.p2.field.spirits.push(oppOd)
    const oppHandBefore = s.players.p2.hand.length
    ok(handleAction(s, "p1", { type: "attack", instanceId: cronus.instanceId }), "CB06-040-e2 Lv2アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppOd.instanceId), "CB06-040-e2: 疲労状態の相手スピリットを破壊")
    assert(!cronus.isRested, "CB06-040-e2: 破壊したことでクロノスが回復")
    assert(s.players.p2.hand.length === oppHandBefore, "CB06-040-e2: 破壊された相手の破壊時効果は発揮されない")

    // 動かない場面: Lv1ではアタック時効果は発揮しない
    const s2 = freshGame("cronus-e2-lv1", "attack", "p1")
    const cLv1 = createInstance(CRONUS, s2.turn, 1)
    s2.players.p1.field.spirits.push(cLv1)
    const oppR = createInstance(D_OPP_BP3000, s2.turn, 1)
    oppR.isRested = true
    s2.players.p2.field.spirits.push(oppR)
    ok(handleAction(s2, "p1", { type: "attack", instanceId: cLv1.instanceId }), "CB06-040-e2 Lv1アタック")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppR.instanceId), "CB06-040-e2: Lv1では破壊されない")
    assert(cLv1.isRested, "CB06-040-e2: Lv1では回復しない")
}

console.log("=== 7. CB06-041 ゲムデウスバグスター（FCB06-11 summonExtraExclude＋FCB06-6 opponentLifeOneToVoid＋e3選択） ===")
{
    // 動かない場面: e1 トラッシュのスピリットが12枚では召喚できない
    const s = freshGame("gemdeus-e1", "main", "p1")
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.reserve = 15
    s.players.p1.trashCards = Array.from({ length: 12 }, () => D_KAMEN_C3)
    const err12 = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    assert(err12 !== null, "FCB06-11 (CB06-041-e1): トラッシュのスピリット12枚では召喚できない")

    // 動く場面: 13枚あれば召喚でき、13枚が除外される
    s.players.p1.trashCards.push(D_KAMEN_C3)
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "FCB06-11 (CB06-041-e1) 13枚除外で召喚")
    assert(s.players.p1.excludedCards.length === 13, `FCB06-11 (CB06-041-e1): 13枚が除外される (got ${s.players.p1.excludedCards.length})`)
    assert(s.players.p1.trashCards.length === 0, "FCB06-11 (CB06-041-e1): トラッシュから13枚抜ける")

    // 動く場面: e2 相手による破壊・バウンスで相手ライフ1個をボイドへ置いて疲労状態で残る
    const gem = s.players.p1.field.spirits.find((sp) => sp.cardId === GEMDEUS)!
    s.players.p2.life = 5
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === gem.instanceId) && gem.isRested, "FCB06-6 (CB06-041-e2): 相手による破壊で疲労状態で残る")
    assert(s.players.p2.life === 4, `FCB06-6 (CB06-041-e2): 相手ライフが1減る (got ${s.players.p2.life})`)

    gem.isRested = false
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["white"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === gem.instanceId) && gem.isRested, "FCB06-6 (CB06-041-e2): 相手によるバウンスでも疲労状態で残る")
    assert(s.players.p2.life === 3, `FCB06-6 (CB06-041-e2): バウンス残存でも相手ライフが1減る (got ${s.players.p2.life})`)
}
{
    // 動かない場面: e2 相手ライフがソウルコアのみ（通常コア0）のときは残れない
    const s = freshGame("gemdeus-soul-only", "main", "p2")
    enableSoulCore(s)
    const gem = createInstance(GEMDEUS, s.turn, 1)
    s.players.p1.field.spirits.push(gem)
    s.players.p2.life = 1
    s.players.p2.soulCore = { zone: "life" }
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === gem.instanceId), "FCB06-6 (CB06-041-e2): 相手ライフがソウルコアのみならボイドへ置けず残れない")
    assert(s.players.p2.life === 1, "FCB06-6 (CB06-041-e2): 相手ライフのソウルコアは減らない")
}
{
    // 動く場面: e3 Lv2アタック時で2つのモード（1体トラッシュ／全体リザーブ）を選べる
    const s1 = freshGame("gemdeus-e3-m1", "attack", "p1")
    s1.interactiveTargets = true
    const g1 = createInstance(GEMDEUS, s1.turn, 3) // Lv2
    s1.players.p1.field.spirits.push(g1)
    const o1 = createInstance(D_OPP_BP3000, s1.turn, 2)
    const o2 = createInstance(D_OPP_BP4000, s1.turn, 2)
    s1.players.p2.field.spirits.push(o1, o2)
    s1.players.p2.trashCores = 0
    ok(handleAction(s1, "p1", { type: "attack", instanceId: g1.instanceId }), "CB06-041-e3 アタック(モード1)")
    assert(s1.pendingChoice?.kind === "option", "CB06-041-e3: モード選択待ち")
    ok(handleAction(s1, "p1", { type: "resolveChoice", option: "相手のスピリット1体のコアすべてをトラッシュに置く" }), "CB06-041-e3 モード1選択")
    ok(handleAction(s1, "p1", { type: "resolveChoice", instanceId: o1.instanceId }), "CB06-041-e3 対象o1選択")
    assert(s1.players.p2.trashCores === 2 && s1.players.p2.field.spirits.length === 1, "CB06-041-e3: モード1で1体のコア2個をトラッシュへ")

    const s2 = freshGame("gemdeus-e3-m2", "attack", "p1")
    s2.interactiveTargets = true
    const g2 = createInstance(GEMDEUS, s2.turn, 3)
    s2.players.p1.field.spirits.push(g2)
    s2.players.p2.field.spirits.push(createInstance(D_OPP_BP3000, s2.turn, 2), createInstance(D_OPP_BP4000, s2.turn, 3))
    s2.players.p2.reserve = 0
    ok(handleAction(s2, "p1", { type: "attack", instanceId: g2.instanceId }), "CB06-041-e3 アタック(モード2)")
    ok(handleAction(s2, "p1", { type: "resolveChoice", option: "相手のスピリットすべてのコアすべてを相手のリザーブに置く" }), "CB06-041-e3 モード2選択")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.reserve === 5, `CB06-041-e3: モード2で相手全スピリットのコア5個をリザーブへ (reserve=${s2.players.p2.reserve})`)
}

console.log("=== 8. CB06-043 仮面ライダーエボル ブラックホールフォーム（FCB06-12 相手バウンスコスト召喚＋FCB06-13 vanishTo:excluded） ===")
{
    // 動く場面: e1 アタックステップのフラッシュで相手コスト8以下をバウンスして2コストで召喚
    const s = freshGame("evol-e1-ok", "attack", "p1")
    const atk = createInstance(D_KAMEN_C3, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    s.players.p1.hand = [EVOL_BH]
    s.players.p1.reserve = 5
    const oppSp = createInstance(D_OPP_BP15000, s.turn, 1) // コスト6(<=8)
    s.players.p2.field.spirits.push(oppSp)

    openP1Flash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-043-e1", paySources: [] }), "FCB06-12 (CB06-043-e1) 使用")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(D_OPP_BP15000), "FCB06-12 (CB06-043-e1): コスト8以下の相手スピリットを手札に戻す")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === EVOL_BH), "FCB06-12 (CB06-043-e1): エボルBHが召喚される")
    assert(s.players.p1.reserve === 2, `FCB06-12 (CB06-043-e1): 2コスト支払い+1コア維持でリザーブ5→2 (got ${s.players.p1.reserve})`)
}
{
    // 動かない場面: e1 コスト9以上の相手スピリットしかいない／メインステップでは使用できない
    const s = freshGame("evol-e1-ng", "attack", "p1")
    const atk = createInstance(D_KAMEN_C3, s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    s.players.p1.hand = [EVOL_BH]
    s.players.p2.field.spirits.push(createInstance(D_OPP_COST9, s.turn, 1))
    openP1Flash(s, atk.instanceId)
    const errCost9 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-043-e1", paySources: [] })
    assert(errCost9 !== null, "FCB06-12 (CB06-043-e1): コスト9の相手スピリットしかいない場合は使用できない")

    const sMain = freshGame("evol-e1-main", "main", "p1")
    sMain.players.p1.hand = [EVOL_BH]
    sMain.players.p2.field.spirits.push(createInstance(D_OPP_BP3000, sMain.turn, 1))
    const errMain = handleAction(sMain, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-043-e1", paySources: [] })
    assert(errMain !== null, "CB06-12 (CB06-043-e1): メインステップでは使用できない")
}
{
    // 動く場面: e2/e3 Lv2アタック時・ブロック時でコア2個をリザーブへ→消滅した相手スピリット/アルティメットはゲームから除外
    const s = freshGame("evol-e2-vanish", "attack", "p1")
    const evol = createInstance(EVOL_BH, s.turn, 2) // Lv2
    s.players.p1.field.spirits.push(evol)
    const oppUlt = createInstance(D_OPP_ULT, s.turn, 2) // コア2→0で消滅
    s.players.p2.field.ultimates.push(oppUlt)
    ok(handleAction(s, "p1", { type: "attack", instanceId: evol.instanceId }), "CB06-043-e2 Lv2アタック")
    assert(s.players.p2.field.ultimates.length === 0, "CB06-043-e2: 相手アルティメットのコア2個を取り除いて消滅")
    assert(s.players.p2.excludedCards.includes(D_OPP_ULT) && !s.players.p2.trashCards.includes(D_OPP_ULT), "FCB06-13 (CB06-043-e2): 消滅したアルティメットはトラッシュではなくゲームから除外")

    // 動かない場面: コア3個の相手から2個取り除いても消滅しなければ除外されない
    const s2 = freshGame("evol-e2-survive", "attack", "p1")
    const evol2 = createInstance(EVOL_BH, s2.turn, 2)
    s2.players.p1.field.spirits.push(evol2)
    const opp3 = createInstance(D_OPP_BP4000, s2.turn, 3)
    s2.players.p2.field.spirits.push(opp3)
    ok(handleAction(s2, "p1", { type: "attack", instanceId: evol2.instanceId }), "CB06-043-e2 Lv2アタック(非消滅)")
    assert(opp3.cores === 1 && s2.players.p2.excludedCards.length === 0, "FCB06-13 (CB06-043-e2): 消滅しなければ除外されない")
}

console.log("=== 9. CB06-065 仮面ライダーゲンム ゾンビアクションゲーマー レベルX-0（FCB06-14 trashSummonAtEndStep turn:both/pay:fixed3＋チェンジ） ===")
{
    // 動く場面: e1 自分のエンドステップ・相手のエンドステップの両方でトラッシュから3コスト召喚できる
    const sOwn = freshGame("genm-own-end", "attack", "p1")
    sOwn.players.p1.trashCards = [GENM_X0]
    sOwn.players.p1.reserve = 5
    ok(handleAction(sOwn, "p1", { type: "endTurn" }), "CB06-065-e1 自分エンドステップ")
    assert(sOwn.players.p1.field.spirits.some((sp) => sp.cardId === GENM_X0), "FCB06-14 (CB06-065-e1): 自分のエンドステップにトラッシュから召喚")
    assert(sOwn.players.p1.reserve === 1, `FCB06-14 (CB06-065-e1): 3コスト支払い+維持1コアでリザーブ5→1 (got ${sOwn.players.p1.reserve})`)

    const sOpp = freshGame("genm-opp-end", "attack", "p2")
    sOpp.players.p1.trashCards = [GENM_X0]
    sOpp.players.p1.reserve = 5
    ok(handleAction(sOpp, "p2", { type: "endTurn" }), "CB06-065-e1 相手エンドステップ")
    assert(sOpp.players.p1.field.spirits.some((sp) => sp.cardId === GENM_X0), "FCB06-14 (CB06-065-e1): 相手のエンドステップにもトラッシュから召喚")
}
{
    // 動かない場面: e1 コア不足では召喚できない、かつ既存 turn:"own"（BS25-012）は相手のエンドステップでは働かない
    const sLow = freshGame("genm-low-cores", "attack", "p2")
    sLow.players.p1.trashCards = [GENM_X0]
    sLow.players.p1.reserve = 3 // 3コスト払うと維持コア不足
    ok(handleAction(sLow, "p2", { type: "endTurn" }), "CB06-065-e1 コア不足エンドステップ")
    assert(!sLow.players.p1.field.spirits.some((sp) => sp.cardId === GENM_X0), "FCB06-14 (CB06-065-e1): コア不足なら召喚されない")

    const sOwnOnly = freshGame("bs25-012-opp-end", "attack", "p2")
    sOwnOnly.players.p1.trashCards = ["BS25-012"]
    sOwnOnly.players.p1.reserve = 10
    ok(handleAction(sOwnOnly, "p2", { type: "endTurn" }), "BS25-012 相手エンドステップ")
    assert(!sOwnOnly.players.p1.field.spirits.some((sp) => sp.cardId === "BS25-012"), "FCB06-14: turn:own の既存カード(BS25-012)は相手のエンドステップでは働かない")
}
{
    // 動く場面: e2 チェンジでコスト6以下の疲労相手1体破壊＋仮面コスト6以下と回復状態で入れ替え
    const s = freshGame("genm-e2", "attack", "p1")
    const base = createInstance(D_KAMEN_C4, s.turn, 1)
    s.players.p1.field.spirits.push(base)
    s.players.p1.hand = [GENM_X0]
    const oppRested = createInstance(D_OPP_BP4000, s.turn, 1)
    oppRested.isRested = true
    const oppFresh = createInstance(D_OPP_BP3000, s.turn, 1)
    s.players.p2.field.spirits.push(oppRested, oppFresh)
    openP1Flash(s, base.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-065-e2", paySources: [] }), "CB06-065-e2 チェンジ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB06-065-e2: コスト6以下の疲労相手を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "CB06-065-e2: 回復状態の相手は破壊されない")
    const genm = s.players.p1.field.spirits.find((sp) => sp.cardId === GENM_X0)
    assert(genm !== undefined && !genm.isRested, "CB06-065-e2: 仮面コスト6以下と回復状態で入れ替え")
}

console.log("=== 10. CB06-CP02 新檀黎斗（FCB06-6 limit per:game count:99【神域】＋【神技：3】useChangeFree） ===")
{
    // 動く場面: e1 仮面スピリット破壊時にコア2個ボイドで疲労状態で残る
    const s = freshGame("kuroto-e1", "main", "p2")
    const gw = createInstance(KUROTO, s.turn, 4)
    s.players.p1.field.grandwalkers.push(gw)
    const kamen = createInstance(D_KAMEN_C4, s.turn, 1)
    const nonKamen = createInstance(D_NON_KAMEN_C3, s.turn, 1)
    s.players.p1.field.spirits.push(kamen, nonKamen)

    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "仮面" } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kamen.instanceId) && kamen.isRested, "CB06-CP02-e1: 仮面スピリットが疲労状態で残る")
    assert(gw.cores === 2, `CB06-CP02-e1: 創界神コア4→2 (got ${gw.cores})`)
    assert((s.players.p1.reviveOnDestroyGameCounts?.["CB06-CP02-e1"] ?? 0) === 1, "FCB06-6 (CB06-CP02-e1): ゲーム中回数カウントが1になる")

    // 動かない場面: 非仮面スピリット破壊時は残せない（コアも減らない）
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "古竜" } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === nonKamen.instanceId), "CB06-CP02-e1: 非仮面スピリットは残せない")
    assert(gw.cores === 2, "CB06-CP02-e1: 非仮面破壊ではコアは減らない")

    // 動かない場面: コア1個以下では残せない
    gw.cores = 1
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "仮面" } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kamen.instanceId), "CB06-CP02-e1: 創界神コア1個では残せない")
}
{
    // 動く場面: e2 Lv2【神技：3】でアタックステップのフラッシュにコア3個ボイドで手札のチェンジを無償使用
    const s = freshGame("kuroto-e2-ok", "attack", "p1")
    const gw = createInstance(KUROTO, s.turn, 3) // Lv2
    s.players.p1.field.grandwalkers.push(gw)
    const base = createInstance(D_KAMEN_C4, s.turn, 1)
    s.players.p1.field.spirits.push(base)
    s.players.p1.hand = [GENM_X0]
    s.players.p1.reserve = 0 // 0コストで使えることの確認
    const oppRested = createInstance(D_OPP_BP4000, s.turn, 1)
    oppRested.isRested = true
    s.players.p2.field.spirits.push(oppRested)

    openP1Flash(s, base.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB06-CP02-e2" }), "CB06-CP02-e2 【神技：3】発動")
    assert(gw.cores === 0, `CB06-CP02-e2: 創界神コア3→0 (got ${gw.cores})`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB06-CP02-e2: 無償使用したチェンジの破壊効果が発揮")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GENM_X0), "CB06-CP02-e2: 無償使用したチェンジで入れ替え完了")

    // 動かない場面: Lv1（コア2個）・メインステップ・手札にチェンジなしでは発動不可
    const sLv1 = freshGame("kuroto-e2-lv1", "attack", "p1")
    const gwLv1 = createInstance(KUROTO, sLv1.turn, 2)
    sLv1.players.p1.field.grandwalkers.push(gwLv1)
    const sp1 = createInstance(D_KAMEN_C4, sLv1.turn, 1)
    sLv1.players.p1.field.spirits.push(sp1)
    sLv1.players.p1.hand = [GENM_X0]
    openP1Flash(sLv1, sp1.instanceId)
    assert(handleAction(sLv1, "p1", { type: "activateAbility", instanceId: gwLv1.instanceId, effectId: "CB06-CP02-e2" }) !== null, "CB06-CP02-e2: Lv1(コア2)では発動できない")

    const sNoChange = freshGame("kuroto-e2-nochange", "attack", "p1")
    const gw3 = createInstance(KUROTO, sNoChange.turn, 3)
    sNoChange.players.p1.field.grandwalkers.push(gw3)
    const sp2 = createInstance(D_KAMEN_C4, sNoChange.turn, 1)
    sNoChange.players.p1.field.spirits.push(sp2)
    sNoChange.players.p1.hand = [D_KAMEN_C3]
    openP1Flash(sNoChange, sp2.instanceId)
    assert(handleAction(sNoChange, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "CB06-CP02-e2" }) !== null, "CB06-CP02-e2: 手札にチェンジがないときは発動できない")
}

summary()
