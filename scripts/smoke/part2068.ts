// smoke パート2068（BS46-u11 全11枚 ＋ 《神煌臨》）
import { assert, createGame, createInstance as rawCreateInstance, effectiveBp, enableSoulCore, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { Color, EffectDef, GrandwalkerEffectDef, KourinMode } from "../../server/src/type"
import { symbolUnitsForInstance } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { instLevels } from "../../shared/rules/level"
import { kourinCheckCard, godKourinDestSpirits } from "../../shared/rules/kourin"
import { doKourinByMode } from "../../server/src/logic/keywords/kourin"
import { activatableAbility } from "../../shared/rules/activation"
import { usableGrandwalkerSkills } from "../../server/src/logic/grandwalker/skill"
import { canPayResolve } from "../../server/src/logic/actions/pay"

const KOURIN_HAND: KourinMode = { from: "hand", condition: "asPrinted", soul: "asPrinted", timing: "asPrinted" }

const createInstance = (cardId: string, cores: number, level = 1) => rawCreateInstance(cardId, level, cores)

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1）
const VANILLA_BLUE = "BS01-084" // シードラ（青・コスト1）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・オリン）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・エジット）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・オリン）
const SET = "BS45-X09" // 創界神セト（青・エジット）
const ANTARC = "BS46-XX02" // 創界神アンターク（6色）
const Z_BOAR = "BS46-009" // サンダー・Z・ボアー（赤・コスト5・皇獣）

const C_X12 = "BS46-X12" // 創界神ラー
const C_X11 = "BS46-X11" // 創界神アテナ
const C_026 = "BS46-026" // 爆弾ドール†ミモザ†
const C_X08 = "BS46-X08" // 砂海帝王セトナック3世
const C_X04 = "BS46-X04" // 鋼鉄騎神アテナイアー
const C_XX01 = "BS46-XX01" // アルティメット・リバース・ドラゴン
const C_X01 = "BS46-X01" // 雷神獣皇サンダー・Z・レオン
const C_X05 = "BS46-X05" // 太陽神獣セクメトゥーム

// 検証用ダミーカード
const D_SOJU_C1 = "ZTEST2068-SOJU-C1"
const D_SOJU_C2 = "ZTEST2068-SOJU-C2"
const D_SOJU_C4 = "ZTEST2068-SOJU-C4"
const D_SOJU_C6 = "ZTEST2068-SOJU-C6"
const D_SOJU_C8 = "ZTEST2068-SOJU-C8"
const D_KIJIN_C2 = "ZTEST2068-KIJIN-C2"
const D_KIJIN_C3 = "ZTEST2068-KIJIN-C3"
const D_HERA = "ZTEST2068-GW-HERA"
const D_SAKAI_CARD = "ZTEST2068-SAKAI"
const D_MULTI_SP = "ZTEST2068-MULTI-SP"
const D_IMMUNE_SP = "ZTEST2068-IMMUNE-SP"
const D_HIGH_BP_SP = "ZTEST2068-HIGHBP-SP"
const D_ZERO_BP_SP = "ZTEST2068-ZEROBP-SP"
const D_STACK_OBS = "ZTEST2068-STACK-OBS"
const D_NORMAL_KOURIN = "ZTEST2068-NORM-KOURIN"

function regSpirit(
    cardId: string,
    name: string,
    colors: Color[],
    cost: number,
    family: string[],
    bp = 3000,
    effects: EffectDef[] = [],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp },
            { level: 2, cores: 3, bp: bp + 3000 },
        ],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}

function registerDummies(): void {
    regSpirit(D_SOJU_C1, "テスト想獣1", ["yellow"], 1, ["想獣"], 2000)
    regSpirit(D_SOJU_C2, "テスト想獣2", ["yellow"], 2, ["想獣"], 3000)
    regSpirit(D_SOJU_C4, "テスト想獣4", ["yellow"], 4, ["想獣"], 4000)
    regSpirit(D_SOJU_C6, "テスト想獣6", ["yellow"], 6, ["想獣"], 5000)
    regSpirit(D_SOJU_C8, "テスト想獣8", ["yellow"], 8, ["想獣"], 6000)
    regSpirit(D_KIJIN_C2, "テスト機人2", ["white"], 2, ["機人"], 3000)
    regSpirit(D_KIJIN_C3, "テスト機人3", ["white"], 3, ["機人"], 4000)
    regSpirit(D_SAKAI_CARD, "砂海のテスト獣", ["blue"], 2, ["獣頭"], 3000)
    regSpirit(D_MULTI_SP, "テスト多色スピリット", ["red", "blue"], 3, ["古竜"], 4000)
    regSpirit(D_IMMUNE_SP, "テスト耐性スピリット", ["white"], 3, ["機獣"], 5000)
    regSpirit(D_HIGH_BP_SP, "テスト高BPスピリット", ["red"], 5, ["古竜"], 25000)
    regSpirit(D_ZERO_BP_SP, "テストBP0スピリット", ["red"], 1, ["古竜"], 0)
    regSpirit(D_STACK_OBS, "テスト煌臨観測", ["red"], 2, ["皇獣"], 3000, [
        {
            id: `${D_STACK_OBS}-e1`,
            kind: "fieldEvent",
            event: "ownKourinStacking",
            levels: [1, 2],
            action: { type: "draw", count: 1 },
        },
    ])
    regSpirit(D_NORMAL_KOURIN, "テスト通常煌臨", ["red"], 6, ["皇獣"], 6000, [
        {
            id: `${D_NORMAL_KOURIN}-e1`,
            kind: "kourin",
            kourinKind: "normal",
            from: ["hand"],
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 1 } },
            window: { phase: "any", turn: "both", timing: "flash" },
        },
    ])
    CARD_DB.set(D_HERA, {
        cardId: D_HERA,
        name: "創界神ヘラ",
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        oracle: { targets: [], limit: null },
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["創界神", "オリン"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 3, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_HERA}-skill`,
                kind: "activated",
                ability: "skill",
                timing: "flash",
                phaseTurn: { phase: "attack", turn: "both" },
                levels: [1, 2],
                action: {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    then: { type: "discard", from: "hand", side: "own", count: 1 },
                },
            } as GrandwalkerEffectDef,
        ],
    })
}

registerDummies()

function setupGame(opts?: { phase?: GameState["phase"]; turnPlayer?: PlayerId; interactive?: boolean }): GameState {
    const state = createGame("room", { p1: "P1", p2: "P2" }, { p1: { [VANILLA_RED]: 10 }, p2: { [VANILLA_RED]: 10 } })
    state.turn = 2
    state.phase = opts?.phase ?? "main"
    state.turnPlayer = opts?.turnPlayer ?? "p1"
    state.interactiveTargets = opts?.interactive ?? false
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    state.players.p2.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    return state
}

// ============================================================
// 1. BS46-X12 創界神ラー
// ============================================================
console.log("--- 1. BS46-X12 創界神ラー ---")
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    const ra = createInstance(C_X12, 0)
    const setGw = createInstance(SET, 0)
    const apollon = createInstance(APOLLON, 0)
    state.players.p1.field.grandwalkers.push(ra, setGw, apollon)
    refreshLevelAsOverrides(state)

    // Lv1・Lv2: 系統「エジット」を持つ自分の創界神ネクサスすべてが黄シンボル扱い
    assert(symbolUnitsForInstance(ra).some((u) => u.includes("yellow")), "ラー自身が黄シンボル扱い")
    assert(symbolUnitsForInstance(setGw).some((u) => u.includes("yellow")), "同エジットのセトも黄シンボル扱い")
    assert(!symbolUnitsForInstance(apollon).some((u) => u.includes("yellow")), "エジットでないアポローンは黄にならない")

    // 《神託》: コスト2以上の想獣召喚で+1、コスト1想獣では不発
    state.players.p1.hand = [D_SOJU_C2, D_SOJU_C1]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0 }) === null, "コスト2想獣召喚")
    assert(ra.cores === 1, `コスト2想獣で《神託》+1（実際=${ra.cores}）`)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0 }) === null, "コスト1想獣召喚")
    assert(ra.cores === 1, `コスト1想獣では《神託》不発（実際=${ra.cores}）`)

    // 【神技：3】メインステップ・ターン1回: 3コアボイド送り→3枚オープン→想獣をコスト合計8まで回収・残り破棄
    ra.cores = 4
    state.players.p1.hand = []
    state.players.p1.deck = [D_SOJU_C6, D_SOJU_C2, D_SOJU_C4, VANILLA_RED]
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: ra.instanceId, effectId: "BS46-X12-e2" }) === null, "ラー【神技：3】起動")
    assert(ra.cores === 1, `ラー【神技：3】で3コア消費（残=${ra.cores}）`)
    const addedCost = state.players.p1.hand.reduce((s, id) => s + (CARD_DB.get(id)?.cost ?? 0), 0)
    assert(addedCost <= 8 && state.players.p1.hand.length >= 1, `想獣をコスト合計8まで回収（hand=${state.players.p1.hand.join(",")}）`)
    assert(state.players.p1.trashCards.length >= 1, "残りは破棄される")

    // 【神域】Lv2 自分のアタックステップ: コスト2/8の黄スピリットはブロックされない（コスト4はブロック可）
    ra.cores = 8 // Lv2
    state.phase = "attack"
    const s2 = createInstance(D_SOJU_C2, 1)
    const s4 = createInstance(D_SOJU_C4, 1)
    const s8 = createInstance(D_SOJU_C8, 1)
    const blk = createInstance(VANILLA_RED, 1)
    state.players.p1.field.spirits = [s2, s4, s8]
    state.players.p2.field.spirits = [blk]
    refreshLevelAsOverrides(state)
    assert(canBlock(state, "p2", blk, "p1", s2) !== null, "ラーLv2: コスト2黄スピリットはブロックされない")
    assert(canBlock(state, "p2", blk, "p1", s8) !== null, "ラーLv2: コスト8黄スピリットはブロックされない")
    assert(canBlock(state, "p2", blk, "p1", s4) === null, "ラーLv2: コスト4黄スピリットはブロックできる")
    ra.cores = 1 // Lv1
    refreshLevelAsOverrides(state)
    assert(canBlock(state, "p2", blk, "p1", s2) === null, "ラーLv1: ブロックされない効果は無効")
}

// ============================================================
// 2. BS46-X11 創界神アテナ
// ============================================================
console.log("--- 2. BS46-X11 創界神アテナ ---")
{
    const state = setupGame({ phase: "attack", turnPlayer: "p1" })
    const athena = createInstance(C_X11, 2)
    const kijin = createInstance(D_KIJIN_C3, 1)
    kijin.isRested = true
    const atk = createInstance(VANILLA_RED, 1)
    const oppSp = createInstance(VANILLA_RED, 1)
    state.players.p1.field.grandwalkers.push(athena)
    state.players.p1.field.spirits.push(kijin, atk)
    state.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
    refreshLevelAsOverrides(state)

    assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュ窓を作るためアタック")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    // 手元の機人0枚なら【神技：4】は4コア必要→2コアでは起動不可
    assert(activatableAbility(state, "p1", athena) === null, "機人手元0枚・コア2ではアテナ【神技：4】不可")

    // 手元に機人3枚以上→最大-3で1コアになる
    state.players.p1.tegamoto = [D_KIJIN_C2, D_KIJIN_C2, D_KIJIN_C3, D_KIJIN_C3]
    assert(grandwalkerSkillCost(state, "p1", athena, 4, undefined, { per: "ownTegamoto", pick: { family: "機人" }, amount: 1, max: 3 }) === 1, "手元の機人4枚で最大-3→1コア")
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "BS46-X11-e2" }) === null, "アテナ【神技】起動")
    assert(athena.cores === 1, `アテナ【神技】1コア消費（残=${athena.cores}）`)
    assert(!kijin.isRested, "機人スピリットが回復した")
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.hand.includes(VANILLA_RED), "回復したので相手スピリットが手札に戻った")

    // すでに回復中の機人しかいないときは起動しても回復できずバウンス不発
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス2")
    const oppSp2 = createInstance(VANILLA_RED, 1)
    state.players.p2.field[fieldZoneOf(oppSp2.cardId)].push(oppSp2)
    athena.cores = 2
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "BS46-X11-e2" }) === null, "回復済み機人でもアテナ【神技】自体は起動可能")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppSp2.instanceId), "回復済み機人を選んでも回復できずバウンス不発")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス3")

    // 【神域】Lv2: 手元封鎖中でも手元の機人を召喚可能（Q22922）
    athena.cores = 3 // Lv2
    state.timedEffects.push({
        sourceInstanceId: "dummy",
        ownerPid: "p2",
        until: "turn",
        target: { kind: "player", pid: "p1" },
        content: [{ type: "playerRule", rule: { type: "cantUseTegamotoCardsForPid" } }],
    })
    refreshLevelAsOverrides(state)
    const beforeSp = state.players.p1.field.spirits.length
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "BS46-X11-e3" }) === null, "アテナ【神域】起動")
    assert(state.players.p1.field.spirits.length === beforeSp + 1, "Q22922: 手元封鎖中でもアテナ【神域】で手元の機人を召喚できる")
}

// ============================================================
// 3. BS46-026 爆弾ドール†ミモザ†
// ============================================================
console.log("--- 3. BS46-026 爆弾ドール†ミモザ† ---")
{
    const state = setupGame({ phase: "attack", turnPlayer: "p1" })
    const hera = createInstance(D_HERA, 3)
    const atk = createInstance(VANILLA_RED, 1)
    const oppSp = createInstance(VANILLA_RED, 3)
    state.players.p1.field.grandwalkers.push(hera)
    state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
    state.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
    state.players.p1.hand = [C_026]
    state.players.p1.reserve = 5
    assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    // 創界神ヘラの【神技】で手札から破棄→1コスト支払って召喚→召喚時で相手コア2個リザーブへ
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: `${D_HERA}-skill` }) === null, "ヘラ【神技】起動")
    const mimosa = state.players.p1.field.spirits.find((s) => s.cardId === C_026)
    assert(mimosa !== undefined, "創界神ヘラの【神技】破棄でミモザが1コスト召喚された")
    assert(oppSp.cores === 1, `ミモザ召喚時で相手コア2個除去（残=${oppSp.cores}）`)

    // ヘラ以外の通常破棄では召喚されない
    const state2 = setupGame({ phase: "main", turnPlayer: "p1" })
    state2.players.p1.hand = [C_026]
    resolveAction(state2, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(state2.players.p1.field.spirits.every((s) => s.cardId !== C_026), "通常破棄ではミモザは召喚されない")
}

// ============================================================
// 4. BS46-X08 砂海帝王セトナック3世
// ============================================================
console.log("--- 4. BS46-X08 砂海帝王セトナック3世 ---")
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    const x08 = createInstance(C_X08, 2, 4) // Lv4
    const oppGw = createInstance(APOLLON, 4)
    state.players.p1.field[fieldZoneOf(x08.cardId)].push(x08)
    state.players.p2.field.grandwalkers.push(oppGw)
    refreshLevelAsOverrides(state)

    // Lv4: 相手創界神のLv2コスト+3・【神技】コア+3（Q19515。アポローンLv2は元5）
    const lv2Cost = () => instLevels(oppGw).find((l) => l.level === 2)?.cores
    assert(lv2Cost() === 8, `相手創界神アポローンLv2コスト 5+3=8（実際=${lv2Cost()}）`)
    assert(grandwalkerSkillCost(state, "p2", oppGw, 3) === 6, `相手創界神【神技】コスト 3+3=6（実際=${grandwalkerSkillCost(state, "p2", oppGw, 3)}）`)

    // Lv3 では増えない
    x08.cores = 1
    refreshLevelAsOverrides(state)
    assert(lv2Cost() === 5, "X08 Lv3では相手創界神Lv2コストは増えない")
    assert(grandwalkerSkillCost(state, "p2", oppGw, 3) === 3, "X08 Lv3では相手創界神【神技】コストは増えない")

    // 相手の効果で離れるとき（破壊）：1ドロー→「砂海」を破棄→疲労状態で残る（Q19527）
    state.players.p1.hand = []
    state.players.p1.deck = [D_SAKAI_CARD, VANILLA_RED]
    const oppSrc = createInstance(VANILLA_RED, 1)
    state.players.p2.field[fieldZoneOf(oppSrc.cardId)].push(oppSrc)
    resolveAction(state, "p2", oppSrc, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(state.players.p1.field.ultimates.some((u) => u.instanceId === x08.instanceId), "砂海を破棄したのでX08は破壊されず残る")
    assert(x08.isRested === true, "残ったX08は疲労状態になる")

    // 相手の効果でバウンスされるとき：「砂海」を破棄→疲労状態で残る
    x08.isRested = false
    state.players.p1.hand = []
    state.players.p1.deck = [D_SAKAI_CARD, VANILLA_RED]
    resolveAction(state, "p2", oppSrc, { type: "return", to: "hand", count: 1, filter: { kinds: ["ultimate"] } })
    assert(state.players.p1.field.ultimates.some((u) => u.instanceId === x08.instanceId) && x08.isRested, "バウンス時も砂海破棄で疲労状態で残る")

    // 「砂海」でないカードを破棄したときはそのまま離れる
    x08.isRested = false
    state.players.p1.hand = []
    state.players.p1.deck = [VANILLA_RED, VANILLA_RED]
    resolveAction(state, "p2", oppSrc, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(state.players.p1.field.ultimates.length === 0, "砂海以外を破棄したら通常通り破壊される")
}

// ============================================================
// 5. BS46-X04 鋼鉄騎神アテナイアー（手元シンボル軽減 ＋ 【界放：2】払う/払わない）
// ============================================================
console.log("--- 5. BS46-X04 鋼鉄騎神アテナイアー ---")
{
    // 5a. 手元の機人カードのシンボルで軽減して召喚（コスト8・白4軽減・手元に機人4枚→4コストで召喚可能）
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    state.players.p1.hand = [C_X04]
    state.players.p1.tegamoto = [D_KIJIN_C2, D_KIJIN_C2, D_KIJIN_C3, D_KIJIN_C3]
    state.players.p1.reserve = 5 // 4コスト支払い＋1コア維持
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0 }) === null, "X04召喚")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === C_X04), "手元の機人4枚の白シンボルで軽減し4コストでX04召喚成功")

    // 5b. 【界放：2】で払う場面（interactiveTargets: true）
    const statePay = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
    const x04 = createInstance(C_X04, 2) // Lv2
    const artemis = createInstance(ARTEMIS, 3)
    statePay.players.p1.field[fieldZoneOf(x04.cardId)].push(x04)
    statePay.players.p1.field.grandwalkers.push(artemis)
    refreshLevelAsOverrides(statePay)
    assert(handleAction(statePay, "p1", { type: "attack", instanceId: x04.instanceId }) === null, "X04アタック(払う)")
    let guard = 0
    let sawPayPrompt = false
    while (statePay.pendingChoice && guard++ < 10) {
        const ch = statePay.pendingChoice
        if (ch.orderPick) {
            assert(handleAction(statePay, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys }) === null, "orderPick解決")
        } else if (ch.kind === "option" && ch.options) {
            sawPayPrompt = true
            assert(handleAction(statePay, ch.pid, { type: "resolveChoice", option: ch.options[0]! }) === null, "払うを選択")
        } else {
            assert(handleAction(statePay, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! }) === null, "対象選択")
        }
    }
    assert(sawPayPrompt, "X04【界放：2】の「さらに、〜することで」で払うか確認された")
    assert(artemis.cores === 1 && x04.cores === 4, `払った結果: アルテミス=${artemis.cores}, X04=${x04.cores}`)
    assert(
        statePay.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "attackStepEndPrevented")),
        "払ったのでアタックステップ終了不可が付いた",
    )

    // 5c. 【界放：2】で払わない場面（interactiveTargets: true）
    const stateDecline = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
    const x04b = createInstance(C_X04, 2)
    const artemisB = createInstance(ARTEMIS, 3)
    stateDecline.players.p1.field[fieldZoneOf(x04b.cardId)].push(x04b)
    stateDecline.players.p1.field.grandwalkers.push(artemisB)
    refreshLevelAsOverrides(stateDecline)
    assert(handleAction(stateDecline, "p1", { type: "attack", instanceId: x04b.instanceId }) === null, "X04アタック(払わない)")
    guard = 0
    let declined = false
    while (stateDecline.pendingChoice && guard++ < 10) {
        const ch = stateDecline.pendingChoice
        if (ch.orderPick) {
            assert(handleAction(stateDecline, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys }) === null, "orderPick解決")
        } else if (ch.kind === "option" && ch.options) {
            declined = true
            assert(handleAction(stateDecline, ch.pid, { type: "resolveChoice" }) === null, "払わない（辞退）を選択")
        } else {
            assert(handleAction(stateDecline, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! }) === null, "対象選択")
        }
    }
    assert(declined, "X04【界放：2】で払わないを選んだ")
    assert(artemisB.cores === 3 && x04b.cores === 2, "払わなかったので創界神コアは動かない")
    assert(
        stateDecline.timedEffects.some((t) => t.content.some((c) => c.type === "immune")),
        "払わなくても前半のスピリット/マジック耐性は付いている",
    )
    assert(
        !stateDecline.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "attackStepEndPrevented")),
        "払わなかったのでアタックステップ終了不可は付かない",
    )
}

// ============================================================
// 6. BS46-XX01 アルティメット・リバース・ドラゴン
// ============================================================
console.log("--- 6. BS46-XX01 アルティメット・リバース・ドラゴン ---")
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    const antarc = createInstance(ANTARC, 1)
    state.players.p1.field.grandwalkers.push(antarc)
    // 単色スピリット：赤×2、青×1、多色×1 → 色の種類数は 2（赤・青）
    state.players.p1.field.spirits.push(
        createInstance(VANILLA_RED, 1),
        createInstance(VANILLA_RED, 1),
        createInstance(VANILLA_BLUE, 1),
        createInstance(D_MULTI_SP, 1),
    )
    const opp1 = createInstance(VANILLA_RED, 1)
    const opp2 = createInstance(VANILLA_RED, 1)
    const opp3 = createInstance(VANILLA_RED, 1)
    state.players.p2.field.spirits.push(opp1, opp2, opp3)
    state.players.p1.hand = [C_XX01]
    state.players.p1.reserve = 10
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0 }) === null, "XX01召喚")
    assert(state.players.p1.field.ultimates.some((u) => u.cardId === C_XX01), "創界神アンタークがいるのでXX01召喚可能")
    assert(state.players.p2.field.spirits.length === 1, `単色2色（赤・青）ぶん相手2体をデッキ下へ戻した（残=${state.players.p2.field.spirits.length}）`)

    // 【界放：1】相手は[ソウルコア]を使って《煌臨》できない（Q19523・Q19524）
    const stateK = setupGame({ phase: "attack", turnPlayer: "p2" })
    enableSoulCore(stateK)
    stateK.timedEffects.push({
        sourceInstanceId: "xx01",
        ownerPid: "p1",
        until: "turn",
        target: { kind: "player", pid: "p2" },
        content: [{ type: "playerRule", rule: { type: "forbidSoulCoreKourin" } }],
    })
    const p2Boar = createInstance(Z_BOAR, 2)
    stateK.players.p2.field[fieldZoneOf(p2Boar.cardId)].push(p2Boar)
    stateK.players.p2.hand = [D_NORMAL_KOURIN, C_X01]
    assert(handleAction(stateK, "p2", { type: "attack", instanceId: p2Boar.instanceId }) === null, "p2アタック")
    assert(handleAction(stateK, "p1", { type: "pass" }) === null, "p1パス")
    const handMode = KOURIN_HAND
    const kourinOk = (r: ReturnType<typeof kourinCheckCard>) => typeof r !== "string"
    // 通常《煌臨》（ソウルコア必須）は不可
    assert(!kourinOk(kourinCheckCard(stateK, "p2", D_NORMAL_KOURIN, handMode)), "Q19523: forbidSoulCoreKourin 中は通常《煌臨》不可")
    // 創界神なしなら《神煌臨》も不可
    assert(!kourinOk(kourinCheckCard(stateK, "p2", C_X01, handMode)), "Q19523: 創界神なしなら《神煌臨》もソウルコア不可で不可")
    // 創界神ありなら《神煌臨》可能（創界神コアを使う）
    const p2Gw = createInstance(APOLLON, 2)
    stateK.players.p2.field.grandwalkers.push(p2Gw)
    assert(kourinOk(kourinCheckCard(stateK, "p2", C_X01, handMode)), "Q19523: 創界神コアがあれば《神煌臨》できる")
    // 「置かずに」（keep）は不可、「置いたものとして」（treatAsPlaced）は可（Q19524）
    assert(!kourinOk(kourinCheckCard(stateK, "p2", D_NORMAL_KOURIN, { ...KOURIN_HAND, timing: "byEffect", soul: "keep" })), "Q19524: 置かずに《煌臨》は不可")
    assert(kourinOk(kourinCheckCard(stateK, "p2", D_NORMAL_KOURIN, { ...KOURIN_HAND, timing: "byEffect", soul: "treatAsPlaced" })), "Q19524: 置いたものとして《煌臨》は可")
}

// ============================================================
// 7. 《神煌臨》 全ケース（BS46-X01・BS46-X05）
// ============================================================
console.log("--- 7. 《神煌臨》 全ケース ---")

// 7a. ソウルコアのみ（創界神なし）→ 支払い方を聞かれずにソウルコアで《神煌臨》
{
    const state = setupGame({ phase: "main", turnPlayer: "p1", interactive: true })
    enableSoulCore(state)
    const boar = createInstance(Z_BOAR, 2)
    state.players.p1.field[fieldZoneOf(boar.cardId)].push(boar)
    state.players.p1.hand = [C_X01]
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: boar.instanceId }) === null, "7a kourin")
    assert(state.pendingChoice === null, "支払い方が1つ（ソウルコアのみ）なら聞かれない")
    assert(boar.cardId === C_X01 && state.players.p1.soulCore?.zone === "trash", "ソウルコアをトラッシュに置いて《神煌臨》完了")
}

// 7b. 創界神のコアのみ（ソウルコアはトラッシュ、創界神1つ・スピリット1体）→ 何も聞かれずに《神煌臨》
{
    const state = setupGame({ phase: "main", turnPlayer: "p1", interactive: true })
    enableSoulCore(state)
    state.players.p1.soulCore = { zone: "trash" }
    const boar = createInstance(Z_BOAR, 2)
    const gw = createInstance(D_HERA, 2) // 神託条件なし（コア増減を純粋に検証）
    state.players.p1.field[fieldZoneOf(boar.cardId)].push(boar)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p1.hand = [C_X01]
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: boar.instanceId }) === null, "7b kourin")
    assert(state.pendingChoice === null, "支払い方1つ・創界神1つ・スピリット1体なら一切聞かれない")
    assert(boar.cardId === C_X01 && gw.cores === 1 && boar.cores === 3, `創界神コアで《神煌臨》完了（gw=${gw.cores}, boar=${boar.cores}）`)
}

// 7c. 両方払える＋創界神2つ＋スピリット2体 → 支払い方→創界神→スピリットを順に選ぶ
{
    const state = setupGame({ phase: "main", turnPlayer: "p1", interactive: true })
    enableSoulCore(state)
    const boar = createInstance(Z_BOAR, 2)
    const other = createInstance(VANILLA_RED, 1)
    const gw1 = createInstance(D_HERA, 2)
    const gw2 = createInstance(D_HERA, 3)
    state.players.p1.field.spirits.push(boar, other)
    state.players.p1.field.grandwalkers.push(gw1, gw2)
    state.players.p1.hand = [C_X01]

    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: boar.instanceId }) === null, "7c kourin")
    assert(state.pendingChoice?.kind === "option", "両方払えるなら支払い方の選択が出る")
    assert(
        state.pendingChoice?.options?.[0] === "ソウルコアをトラッシュに置く" &&
            state.pendingChoice?.options?.[1] === "創界神ネクサスのコア1個をスピリットに置く",
        `支払い方の文言一致（${JSON.stringify(state.pendingChoice?.options)}）`,
    )
    // 創界神のコアを選ぶ
    assert(handleAction(state, "p1", { type: "resolveChoice", option: "創界神ネクサスのコア1個をスピリットに置く" }) === null, "支払い方選択")
    assert(state.pendingChoice?.kind === "target" && state.pendingChoice.candidates.length === 2, "創界神2つから選ぶ")
    assert(handleAction(state, "p1", { type: "resolveChoice", instanceId: gw2.instanceId }) === null, "創界神選択")
    assert(state.pendingChoice?.kind === "target" && state.pendingChoice.candidates.length === 2, "スピリット2体から選ぶ")
    assert(handleAction(state, "p1", { type: "resolveChoice", instanceId: other.instanceId }) === null, "スピリット選択")
    assert(state.pendingChoice === null, "すべて選び終わって《神煌臨》完了")
    assert(
        boar.cardId === C_X01 && gw2.cores === 2 && gw1.cores === 2 && other.cores === 2 && state.players.p1.soulCore?.zone === "reserve",
        "選んだ創界神→選んだスピリットへ移動しソウルコア温存",
    )
}

// 7d. ソウルコアも創界神コアも無ければできない
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    enableSoulCore(state)
    state.players.p1.soulCore = { zone: "trash" }
    const boar = createInstance(Z_BOAR, 2)
    const gwEmpty = createInstance(APOLLON, 0)
    state.players.p1.field[fieldZoneOf(boar.cardId)].push(boar)
    state.players.p1.field.grandwalkers.push(gwEmpty)
    state.players.p1.hand = [C_X01]
    assert(typeof kourinCheckCard(state, "p1", C_X01, KOURIN_HAND) === "string", "ソウルコアも創界神コアも無ければ《神煌臨》できない")
}

// 7e. 「煌臨できない」（cantSummonPick alsoBanKourin）で止まる（Q1077）
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    enableSoulCore(state)
    const boar = createInstance(Z_BOAR, 2)
    const gw = createInstance(APOLLON, 3)
    const banCardId = "ZTEST2068-BAN-KOURIN"
    regSpirit(banCardId, "テスト煌臨禁止", ["red"], 3, ["古竜"], 3000, [
        {
            id: `${banCardId}-e1`,
            kind: "globalConstraint",
            levels: [1, 2],
            constraint: { type: "cantSummonPick", side: "opponent", pick: { cardType: "spirit" }, alsoBanKourin: true },
        },
    ])
    const banSp = createInstance(banCardId, 1)
    state.players.p1.field[fieldZoneOf(boar.cardId)].push(boar)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p2.field[fieldZoneOf(banSp.cardId)].push(banSp)
    state.players.p1.hand = [C_X01]
    assert(typeof kourinCheckCard(state, "p1", C_X01, KOURIN_HAND) === "string", "Q1077: 煌臨できない効果中は《神煌臨》もできない")
}

// 7f. 置かずに煌臨する効果（mode.soul: "keep"）では創界神のコアは動かない（Q1082）
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    enableSoulCore(state)
    const boar = createInstance(Z_BOAR, 2)
    const gw = createInstance(D_HERA, 3)
    state.players.p1.field[fieldZoneOf(boar.cardId)].push(boar)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p1.hand = [C_X01]
    const res = doKourinByMode(state, "p1", C_X01, boar.instanceId, { ...KOURIN_HAND, timing: "byEffect", soul: "keep" }, () => {})
    assert(
        res === "done" && boar.cardId === C_X01 && gw.cores === 3 && state.players.p1.soulCore?.zone === "reserve",
        `Q1082: 置かずに《神煌臨》で創界神のコアは動かない（res=${res}, gw=${gw.cores}）`,
    )
}

// 7g. 「《神煌臨》するとき」はコアを置く前に解決し、重ねる先に置いたコアは『煌臨時』のLvに入る（Q12283）
{
    const state = setupGame({ phase: "main", turnPlayer: "p1" })
    enableSoulCore(state)
    state.players.p1.soulCore = { zone: "trash" }
    const boar = createInstance(Z_BOAR, 2)
    const obs = createInstance(D_STACK_OBS, 1)
    const gw = createInstance(D_HERA, 2)
    state.players.p1.field.spirits.push(boar, obs)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p1.hand = [C_X01]
    const handBefore = state.players.p1.hand.length
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: boar.instanceId }) === null, "7g kourin")
    // hand: -1 (X01) +1 (draw from ownKourinStacking) = handBefore
    assert(state.players.p1.hand.length === handBefore, "Q12283: 《神煌臨》するとき(ownKourinStacking)が発火して1ドローした")
    assert(boar.cores === 3 && gw.cores === 1, "重ねる先に置いたコアが重ね先に乗っている")
}

// 7h. 相手のスピリットに置く（X01 はできる・耐性持ちは不可、X05 はできない）
{
    const state = setupGame({ phase: "attack", turnPlayer: "p1" })
    const ownSp = createInstance(Z_BOAR, 2)
    const oppNormal = createInstance(VANILLA_RED, 1)
    const oppImmune = createInstance(D_IMMUNE_SP, 1)
    state.players.p1.field[fieldZoneOf(ownSp.cardId)].push(ownSp)
    state.players.p2.field.spirits.push(oppNormal, oppImmune)
    state.timedEffects.push({
        sourceInstanceId: oppImmune.instanceId,
        ownerPid: "p2",
        until: "turn",
        target: { kind: "instance", instanceId: oppImmune.instanceId },
        content: [{ type: "immune", against: ["spirit"] }],
    })
    refreshLevelAsOverrides(state)

    const x01Dests = godKourinDestSpirits(state, "p1", C_X01, "anySpirit").map((d) => d.inst.instanceId)
    assert(x01Dests.includes(ownSp.instanceId) && x01Dests.includes(oppNormal.instanceId), "X01: 自分と相手の通常スピリットに置ける")
    assert(!x01Dests.includes(oppImmune.instanceId), "X01: 相手のスピリット耐性持ちには置けない")

    const x05Dests = godKourinDestSpirits(state, "p1", C_X05, "ownSpirit").map((d) => d.inst.instanceId)
    assert(x05Dests.includes(ownSp.instanceId) && !x05Dests.includes(oppNormal.instanceId), "X05: 自分のスピリットのみ（相手には置けない）")
}

// ============================================================
// 8. BS46-X01 雷神獣皇サンダー・Z・レオン（固有効果）
// ============================================================
console.log("--- 8. BS46-X01 固有効果 ---")
{
    const state = setupGame({ phase: "attack", turnPlayer: "p1" })
    const x01 = createInstance(C_X01, 3) // Lv2
    x01.kourinOrigins = [Z_BOAR, Z_BOAR] // 「Z」2枚
    state.players.p1.field[fieldZoneOf(x01.cardId)].push(x01)
    state.players.p1.life = 3
    state.players.p2.life = 5
    state.players.p1.hand = [Z_BOAR]
    assert(handleAction(state, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    assert(state.players.p2.life === 3, `ライフ3以下で煌臨元の「Z」2枚→相手ライフ2点減（残=${state.players.p2.life}）`)
}

// ============================================================
// 9. BS46-X05 太陽神獣セクメトゥーム（煌臨時BP-10000×コスト ＋ Lv3ボイド送り3個）
// ============================================================
console.log("--- 9. BS46-X05 太陽神獣セクメトゥーム ---")
{
    // 9a. 煌臨時：一番上の煌臨元コストと同じ回数BP-10000（重複可・同時）＋新規BP0破壊（元からBP0は不破壊 Q7530/7531）
    const state = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
    enableSoulCore(state)
    const host = createInstance(D_SOJU_C4, 5) // コスト4の想獣 → 4回BP-10000（計-40000）
    const oppHigh = createInstance(D_HIGH_BP_SP, 4) // BP25000 → 3回当てればBP0→破壊（4コア中3個ボイド・1個リザーブ）
    const oppZero = createInstance(D_ZERO_BP_SP, 2) // 元からBP0 → 破壊されない（Q7531）
    state.players.p1.field[fieldZoneOf(host.cardId)].push(host)
    state.players.p2.field.spirits.push(oppHigh, oppZero)
    state.players.p1.hand = [C_X05]
    assert(handleAction(state, "p1", { type: "attack", instanceId: host.instanceId }) === null, "hostアタック")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    const p2ResBefore = state.players.p2.reserve

    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "X05神煌臨")
    // 4回のBP-10000対象選択：すべて oppHigh を選ぶ（重複選択）
    let picks = 0
    while (state.pendingChoice && picks < 6) {
        assert(state.pendingChoice.kind === "target", `X05 BP-10000対象選択 ${picks + 1}回目`)
        assert(handleAction(state, "p1", { type: "resolveChoice", instanceId: oppHigh.instanceId }) === null, `BP-対象 ${picks + 1}`)
        picks++
    }
    assert(picks === 4, `一番上の煌臨元コスト4と同じ4回選択した（実際=${picks}）`)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppHigh.instanceId), "BP0になった高BPスピリットが破壊された")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppZero.instanceId), "Q7531: 元からBP0だったスピリットは破壊されない")
    // Lv3（5コア）の自分のアタックステップなので、破壊された4コアのうち3個がボイド、1個がリザーブへ（Q7532）
    assert(state.players.p2.reserve === p2ResBefore + 1, `Q7532: 4コア中3個ボイド・1個リザーブ（増分=${state.players.p2.reserve - p2ResBefore}）`)

    // 9b. Lv3効果は通常破壊（BP0破壊でない）には反応しない（Q7535）
    const state2 = setupGame({ phase: "attack", turnPlayer: "p1" })
    const x05Lv3 = createInstance(C_X05, 5)
    const oppNormal = createInstance(VANILLA_RED, 4)
    state2.players.p1.field[fieldZoneOf(x05Lv3.cardId)].push(x05Lv3)
    state2.players.p2.field[fieldZoneOf(oppNormal.cardId)].push(oppNormal)
    const res2Before = state2.players.p2.reserve
    resolveAction(state2, "p1", x05Lv3, { type: "destroy", count: 1 })
    assert(state2.players.p2.reserve === res2Before + 4, `Q7535: BP0破壊でない通常破壊は全4コアがリザーブへ（増分=${state2.players.p2.reserve - res2Before}）`)

    // 9c. X05 Lv3が2体いるときは合計6個ボイド（Q7533）
    const state3 = setupGame({ phase: "attack", turnPlayer: "p1" })
    const x05_1 = createInstance(C_X05, 5)
    const x05_2 = createInstance(C_X05, 5)
    const oppA = createInstance(VANILLA_RED, 4)
    const oppB = createInstance(VANILLA_RED, 4)
    state3.players.p1.field.spirits.push(x05_1, x05_2)
    state3.players.p2.field.spirits.push(oppA, oppB)
    const res3Before = state3.players.p2.reserve
    resolveAction(state3, "p1", x05_1, { type: "destroy", all: true, bpZeroDestroy: true })
    assert(state3.players.p2.reserve === res3Before + 2, `Q7533: X05 Lv3×2体で同時破壊8コア中6個ボイド・2個リザーブ（増分=${state3.players.p2.reserve - res3Before}）`)
    assert(effectiveBp(state3, "p1", x05_1) === 16000, "X05 Lv3 BP=16000")
}

// ============================================================
// 10. BS46-X09 創界神ゼウス
// ============================================================
console.log("--- 10. BS46-X09 創界神ゼウス ---")
{
    const C_X09 = "BS46-X09"
    const C_X10 = "BS46-X10"
    const C_030 = "BS46-030"

    // 10a. Lv1・Lv2: 系統：「オリン」を持つ自分の創界神ネクサスすべてのシンボルは赤としても扱う
    {
        const state = setupGame({ phase: "main", turnPlayer: "p1" })
        const zeus = createInstance(C_X09, 0)
        const hera = createInstance(C_X10, 0) // オリン
        const osiris = createInstance(OSIRIS, 0) // エジット（オリンでない）
        state.players.p1.field.grandwalkers.push(zeus, hera, osiris)
        refreshLevelAsOverrides(state)
        const hasRed = (inst: ReturnType<typeof createInstance>) =>
            symbolUnitsForInstance(inst).some((u) => u.includes("red"))
        assert(hasRed(zeus) && hasRed(hera), "ゼウスとオリン創界神（ヘラ）のシンボルが赤としても扱われる")
        assert(!hasRed(osiris), "オリンでない創界神（オシリス）には赤が付かない")
    }

    // 10b. 【神技：3/5】 3個モード／5個モード選択／Q19519（コスト増で不発）／Q22913・Q22914（BS44-CP01不可）
    {
        // ダミー：シンボル2つの相手スピリット
        const D_TWO_SYM = "ZTEST2068-TWO-SYM"
        CARD_DB.set(D_TWO_SYM, {
            cardId: D_TWO_SYM,
            name: "テスト2シンボル獣",
            type: "spirit",
            colors: ["red"],
            cost: 6,
            reduction: [],
            family: ["古竜"],
            levels: [{ level: 1, cores: 1, bp: 5000 }],
            symbol: ["red", "red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        })

        // 3コアのみ → 3個モードが自動選択されシンボル1つを破壊
        const state3 = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
        const zeus3 = createInstance(C_X09, 3)
        const atk3 = createInstance(VANILLA_RED, 1)
        const opp1 = createInstance(VANILLA_RED, 1) // シンボル1
        const opp2 = createInstance(D_TWO_SYM, 1) // シンボル2
        state3.players.p1.field.grandwalkers.push(zeus3)
        state3.players.p1.field[fieldZoneOf(atk3.cardId)].push(atk3)
        state3.players.p2.field.spirits.push(opp1, opp2)
        refreshLevelAsOverrides(state3)
        assert(handleAction(state3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "10b-1 アタック")
        assert(handleAction(state3, "p2", { type: "pass" }) === null, "10b-1 p2パス")
        assert(handleAction(state3, "p1", { type: "activateAbility", instanceId: zeus3.instanceId, effectId: "BS46-X09-e2" }) === null, "ゼウス【神技：3】起動")
        assert(zeus3.cores === 0, `3個モードで3コア消費（残=${zeus3.cores}）`)
        assert(!state3.players.p2.field.spirits.some((s) => s.instanceId === opp1.instanceId), "シンボル1つの相手スピリットが破壊された")
        assert(state3.players.p2.field.spirits.some((s) => s.instanceId === opp2.instanceId), "シンボル2つの相手スピリットは残る")

        // 5コア＋両対象あり → モード選択が出て5個モードを選ぶとシンボル2つを破壊
        const state5 = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
        const zeus5 = createInstance(C_X09, 5)
        const atk5 = createInstance(VANILLA_RED, 1)
        const opp5a = createInstance(VANILLA_RED, 1)
        const opp5b = createInstance(D_TWO_SYM, 1)
        state5.players.p1.field.grandwalkers.push(zeus5)
        state5.players.p1.field[fieldZoneOf(atk5.cardId)].push(atk5)
        state5.players.p2.field.spirits.push(opp5a, opp5b)
        refreshLevelAsOverrides(state5)
        assert(handleAction(state5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "10b-2 アタック")
        assert(handleAction(state5, "p2", { type: "pass" }) === null, "10b-2 p2パス")
        assert(handleAction(state5, "p1", { type: "activateAbility", instanceId: zeus5.instanceId, effectId: "BS46-X09-e2" }) === null, "ゼウス【神技：3/5】起動")
        assert(state5.pendingChoice?.kind === "option" && (state5.pendingChoice.options?.length ?? 0) === 2, "3個/5個のモード選択が出た")
        assert(handleAction(state5, "p1", { type: "resolveChoice", option: state5.pendingChoice!.options![1]! }) === null, "5個モード選択")
        assert(zeus5.cores === 0, `5個モードで5コア消費（残=${zeus5.cores}）`)
        assert(state5.players.p2.field.spirits.some((s) => s.instanceId === opp5a.instanceId), "シンボル1つは残る")
        assert(!state5.players.p2.field.spirits.some((s) => s.instanceId === opp5b.instanceId), "シンボル2つの相手スピリットが破壊された")

        // Q19519: 相手BS46-X08 Lv4（+3個）がいると 3→6 / 5→8 になり印刷数と一致しないため起動不可
        const stateInc = setupGame({ phase: "attack", turnPlayer: "p1" })
        const zeusInc = createInstance(C_X09, 10)
        const atkInc = createInstance(VANILLA_RED, 1)
        const oppX08 = createInstance(C_X08, 6) // Lv4（+3個）
        const oppSym1 = createInstance(VANILLA_RED, 1)
        stateInc.players.p1.field.grandwalkers.push(zeusInc)
        stateInc.players.p1.field[fieldZoneOf(atkInc.cardId)].push(atkInc)
        stateInc.players.p2.field.ultimates.push(oppX08)
        stateInc.players.p2.field.spirits.push(oppSym1)
        refreshLevelAsOverrides(stateInc)
        assert(handleAction(stateInc, "p1", { type: "attack", instanceId: atkInc.instanceId }) === null, "10b-3 アタック")
        assert(handleAction(stateInc, "p2", { type: "pass" }) === null, "10b-3 p2パス")
        assert(activatableAbility(stateInc, "p1", zeusInc) === null, "Q19519: BS46-X08 Lv4(+3)下ではゼウス【神技：3/5】を起動できない")

        // Q22913・Q22914: BS44-CP01 ではゼウスの【神技：3/5】も【神技：6】も発揮できない
        const stateCp = setupGame({ phase: "attack", turnPlayer: "p1" })
        const zeusCp = createInstance(C_X09, 6)
        stateCp.players.p1.field.grandwalkers.push(zeusCp)
        stateCp.players.p2.field.spirits.push(createInstance(VANILLA_RED, 1))
        refreshLevelAsOverrides(stateCp)
        assert(usableGrandwalkerSkills(stateCp, "p1", zeusCp, 0, canPayResolve, null).length === 0, "Q22913・Q22914: BS44-CP01はゼウスの【神技：3/5】も【神技：6】も発揮できない")
    }

    // 10c. 【神技：6】 Q29695（アタック時効果でLv2到達して発揮）＋追加ターンはメインステップのみスキップ、次の通常ターンはメインあり
    {
        const D_KOJU_CHARGE = "ZTEST2068-KOJU-CHARGE"
        CARD_DB.set(D_KOJU_CHARGE, {
            cardId: D_KOJU_CHARGE,
            name: "テスト皇獣チャージ",
            type: "spirit",
            colors: ["red"],
            cost: 4,
            reduction: [],
            family: ["皇獣"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${D_KOJU_CHARGE}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [1],
                    optional: false,
                    action: {
                        type: "placeGrandwalkerCores",
                        pick: { side: "own", name: "創界神ゼウス" },
                        from: "void",
                        count: 1,
                        share: "one",
                    },
                },
            ],
        })
        const state = setupGame({ phase: "attack", turnPlayer: "p1" })
        state.turn = 2
        const zeus = createInstance(C_X09, 5) // 宣言時はLv1（5コア）
        const koju = createInstance(D_KOJU_CHARGE, 1) // アタック時効果でゼウスに+1→Lv2(6コア)
        state.players.p1.field.grandwalkers.push(zeus)
        state.players.p1.field[fieldZoneOf(koju.cardId)].push(koju)
        refreshLevelAsOverrides(state)

        assert(handleAction(state, "p1", { type: "attack", instanceId: koju.instanceId }) === null, "10c 皇獣アタック")
        assert(zeus.cores === 0, `Q29695: アタック時効果でLv2到達→ゼウス【神技：6】が発揮され6コア消費（残=${zeus.cores}）`)
        assert((state.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, "追加ターンが1回積まれた")
        // バトル終了→エンド→追加ターン開始：メインを飛ばして直接アタックステップへ
        assert(handleAction(state, "p2", { type: "pass" }) === null, "10c p2パス")
        assert(handleAction(state, "p1", { type: "pass" }) === null, "10c p1パス")
        assert(handleAction(state, "p2", { type: "takeLife" }) === null, "10c ライフで受ける")
        assert(handleAction(state, "p1", { type: "endTurn" }) === null, "10c 追加ターンへ移行")
        assert(state.turnPlayer === "p1", "追加ターンも p1 のターン")
        assert(state.phase === "attack", `追加ターンはメインステップを飛ばしてアタックステップへ入る（phase=${state.phase}）`)
        assert(!koju.isRested, "追加ターンでリフレッシュステップは行われスピリットが回復している")
        // 追加ターン終了 → 相手ターンへ
        assert(handleAction(state, "p1", { type: "endTurn" }) === null, "10c 追加ターン終了→相手ターン")
        assert(state.turnPlayer === "p2" && state.phase === "main", `相手ターンは通常どおりメインへ（turn=${state.turnPlayer}, phase=${state.phase}）`)
        // 相手ターン終了 → 次の通常の p1 ターンではメインステップを行う
        assert(handleAction(state, "p2", { type: "nextPhase" }) === null, "10c 相手メイン→アタック")
        assert(handleAction(state, "p2", { type: "endTurn" }) === null, "10c 相手アタック→p1通常ターン")
        assert(state.turnPlayer === "p1" && state.phase === "main", `次の通常ターンではメインステップを行う（phase=${state.phase}）`)
    }

    // ============================================================
    // 11. BS46-X10 創界神ヘラ
    // ============================================================
    console.log("--- 11. BS46-X10 創界神ヘラ ---")
    {
        const D_JUKI_NO_SUMMON = "ZTEST2068-JUKI-NO-SUMMON"
        const D_JUKI_SELF_AND_DRAW = "ZTEST2068-JUKI-SELF-DRAW"
        const D_JUKI_TWO_SUMMON = "ZTEST2068-JUKI-TWO-SUMMON"
        const D_OPP_SUMMON_BURST = "ZTEST2068-OPP-SUMMON-BURST"

        regSpirit(D_JUKI_NO_SUMMON, "テスト呪鬼召喚時なし", ["purple"], 3, ["呪鬼"], 3000)
        regSpirit(D_JUKI_SELF_AND_DRAW, "テスト呪鬼自身対象＋ドロー", ["purple"], 4, ["呪鬼"], 4000, [
            {
                id: `${D_JUKI_SELF_AND_DRAW}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1, 2],
                optional: false,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "refresh", target: "self" },
                        { type: "draw", count: 1 },
                    ],
                },
            },
        ])
        regSpirit(D_JUKI_TWO_SUMMON, "テスト呪鬼2召喚時", ["purple"], 5, ["呪鬼"], 5000, [
            {
                id: `${D_JUKI_TWO_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 1 },
            },
            {
                id: `${D_JUKI_TWO_SUMMON}-e2`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 2 },
            },
        ])
        regSpirit(D_OPP_SUMMON_BURST, "テスト召喚時バースト", ["red"], 4, ["古竜"], 4000, [
            {
                id: `${D_OPP_SUMMON_BURST}-burst`,
                kind: "burst",
                event: "opponentSummonEffectResolved",
                action: { type: "draw", count: 2 },
            },
        ])

        // 11a. Q22915: 破棄は任意（断っても1ドローは成立し、手札の呪鬼は残る）
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [D_JUKI_NO_SUMMON]
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "11a アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "11a p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "ヘラ【神技：4】起動")
            assert(state.pendingChoice?.kind === "card" && state.pendingChoice.optional === true, "Q22915: 破棄は任意選択")
            assert(handleAction(state, "p1", { type: "resolveChoice" }) === null, "破棄を辞退")
            assert(hera.cores === 0, "4コア消費済み")
            assert(state.players.p1.hand.length === 2 && state.players.p1.hand.includes(D_JUKI_NO_SUMMON), "1ドローして呪鬼は手札に残った")
        }

        // 11b. Q22921: 召喚時効果を持たない呪鬼も破棄できる
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1" })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [D_JUKI_NO_SUMMON]
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "11b アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "11b p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "11b ヘラ【神技：4】")
            assert(state.players.p1.trashCards.includes(D_JUKI_NO_SUMMON), "Q22921: 召喚時効果を持たない呪鬼も破棄できた")
        }

        // 11c. Q22916・Q22917・Q22918: 召喚時封じ貫通＆相手の召喚時バースト不発＆「このスピリット」対象なし＋後続ドロー解決
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1" })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [D_JUKI_SELF_AND_DRAW]
            state.endStepLocks.push({ pid: "p2", cardId: "BS10-108", locks: ["summonTrigger"], remaining: 2 })
            state.players.p2.burst = D_OPP_SUMMON_BURST
            state.players.p2.burstSet = true
            refreshLevelAsOverrides(state)
            const p1HandBefore = state.players.p1.hand.length
            const p2HandBefore = state.players.p2.hand.length
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "11c アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "11c p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "11c ヘラ【神技：4】")
            // hand: 1 + 1(ヘラドロー) - 1(破棄) + 1(コピー召喚時後続ドロー) = 2
            assert(state.players.p1.hand.length === p1HandBefore + 1, `Q22916・Q22918: 召喚時封じ中でも発揮され後続ドローが解決した（hand=${state.players.p1.hand.length}）`)
            assert(state.players.p2.burstSet && state.players.p2.hand.length === p2HandBefore, "Q22917: 相手の『召喚時』発揮後バーストは発動しない")
        }

        // 11d. Q22920: BS46-026 をヘラ【神技】で破棄 → 先にコピー召喚時（2コアシュート）→ その後に BS46-026 の自己召喚
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1" })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            const oppSp = createInstance(VANILLA_RED, 3)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [C_026]
            state.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "11d アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "11d p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "11d ヘラ【神技：4】")
            // コピー召喚時で oppSp のコアが 3→1 になり、その後に BS46-026 がトラッシュから召喚されて場にいる
            assert(state.players.p1.field.spirits.some((s) => s.cardId === C_026), "Q22920: 破棄した BS46-026 が召喚時解決後に自己召喚された")
            assert(oppSp.cores <= 1, `Q22920: コピー召喚時で相手スピリットからコアが取り除かれた（残=${oppSp.cores}）`)
        }

        // 11e. 召喚時効果が2つある呪鬼を破棄 → どちらを発揮するか選ぶ
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [D_JUKI_TWO_SUMMON]
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "11e アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "11e p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "11e ヘラ【神技：4】")
            assert(state.pendingChoice?.kind === "card", "11e 破棄カード選択")
            assert(handleAction(state, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "11e 2召喚時呪鬼を破棄")
            assert(state.pendingChoice?.kind === "option" && (state.pendingChoice.options?.length ?? 0) === 2, "11e 2つの召喚時効果から選ぶ")
            assert(handleAction(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![1]! }) === null, "11e 2ドロー側を選択")
            // hand: 1 + 1(ヘラ) - 1(破棄) + 2(選んだ召喚時) = 3
            assert(state.players.p1.hand.length === 3, `2つ目の召喚時効果（2ドロー）が発揮された（hand=${state.players.p1.hand.length}）`)
        }

        // 11f. 【神域】Lv2『自分のエンドステップ』: 相手の手札1枚破棄
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1" })
            const hera = createInstance(C_X10, 6) // Lv2
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p2.hand = [VANILLA_RED, VANILLA_BLUE]
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "endTurn" }) === null, "11f アタック→エンドステップ")
            assert(state.players.p2.trashCards.length === 1, `ヘラ【神域】Lv2で相手が手札を1枚破棄した（trash=${state.players.p2.trashCards.length}）`)
        }
    }

    // ============================================================
    // 12. BS46-030 呪巨兵デスアルゴス
    // ============================================================
    console.log("--- 12. BS46-030 呪巨兵デスアルゴス ---")
    {
        // 12a. 通常召喚の『召喚時』: 疲労状態の相手スピリット1体を破壊するが、白マジック/アクセルは無効にしない
        {
            const state = setupGame({ phase: "main", turnPlayer: "p1" })
            const oppRested = createInstance(VANILLA_RED, 1)
            oppRested.isRested = true
            const oppActive = createInstance(VANILLA_BLUE, 1)
            state.players.p2.field.spirits.push(oppRested, oppActive)
            state.timedEffects.push({
                ownerPid: "p2",
                sourceType: "magic",
                sourceColors: ["white"],
                sourceCardId: "BS01-144",
                until: "turn",
                target: { kind: "player", pid: "p2" },
                content: [{ type: "playerRule", rule: { type: "noDeckMill" } }],
            })
            state.players.p1.hand = [C_030]
            state.players.p1.reserve = 10
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "12a デスアルゴス通常召喚")
            assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppRested.instanceId), "疲労状態の相手スピリットが破壊された")
            assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppActive.instanceId), "回復状態の相手スピリットは残る")
            assert(state.timedEffects.length === 1, "通常召喚では白マジックの効果は無効にならない")
        }

        // 12b. 創界神ヘラの【神技】で発揮: 疲労破壊＋効果発揮中の白のマジック／白の【アクセル】を無効化
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1", interactive: true })
            const hera = createInstance(C_X10, 4)
            const atk = createInstance(VANILLA_RED, 1)
            const oppRested = createInstance(VANILLA_RED, 1)
            oppRested.isRested = true
            state.players.p1.field.grandwalkers.push(hera)
            state.players.p1.field[fieldZoneOf(atk.cardId)].push(atk)
            state.players.p1.hand = [C_030]
            state.players.p2.field[fieldZoneOf(oppRested.cardId)].push(oppRested)
            // 効果発揮中の白マジックと白【アクセル】を1件ずつ置く
            state.timedEffects.push(
                {
                    ownerPid: "p2",
                    sourceType: "magic",
                    sourceColors: ["white"],
                    sourceCardId: "BS01-144",
                    until: "turn",
                    target: { kind: "player", pid: "p2" },
                    content: [{ type: "playerRule", rule: { type: "noDeckMill" } }],
                },
                {
                    ownerPid: "p2",
                    sourceType: "spirit",
                    fromAccel: true,
                    sourceColors: ["white"],
                    sourceCardId: D_KIJIN_C2,
                    until: "turn",
                    target: { kind: "instance", instanceId: atk.instanceId },
                    content: [{ type: "bp", amount: -2000 }],
                },
            )
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "12b アタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "12b p2パス")
            assert(handleAction(state, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "12b ヘラ【神技：4】")
            assert(state.pendingChoice?.kind === "card", "12b デスアルゴス破棄選択")
            assert(handleAction(state, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "12b デスアルゴスを破棄")
            // 疲労破壊のあとに白マジック/アクセルの2件から選ぶ選択が出る
            assert(state.pendingChoice?.kind === "option" && (state.pendingChoice.options?.length ?? 0) === 2, "12b 効果発揮中の白マジックと白アクセルの2件が提示された")
            const accelOpt = state.pendingChoice!.options!.find((o) => o.includes("【アクセル】"))
            assert(accelOpt !== undefined, "12b 白【アクセル】が候補にある")
            assert(handleAction(state, "p1", { type: "resolveChoice", option: accelOpt! }) === null, "12b 白【アクセル】を無効化")
            assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppRested.instanceId), "疲労状態の相手スピリットが破壊された")
            assert(state.timedEffects.length === 1 && state.timedEffects[0]!.fromAccel !== true, "選んだ白【アクセル】の効果が無効になり、残りの白マジックは残る")
        }

        // 12c. Lv2『このスピリットのアタック時』: ブロックした相手のスピリット/アルティメットを破壊できる
        {
            const state = setupGame({ phase: "attack", turnPlayer: "p1" })
            const argos = createInstance(C_030, 4) // Lv2
            const oppBlocker = createInstance(VANILLA_RED, 1)
            state.players.p1.field[fieldZoneOf(argos.cardId)].push(argos)
            state.players.p2.field[fieldZoneOf(oppBlocker.cardId)].push(oppBlocker)
            refreshLevelAsOverrides(state)
            assert(handleAction(state, "p1", { type: "attack", instanceId: argos.instanceId }) === null, "12c デスアルゴスアタック")
            assert(handleAction(state, "p2", { type: "pass" }) === null, "12c p2パス")
            assert(handleAction(state, "p1", { type: "pass" }) === null, "12c p1パス")
            assert(handleAction(state, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "12c 相手ブロック")
            assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppBlocker.instanceId), "Lv2アタック時でブロックした相手スピリットを破壊した")
        }
    }
}

console.log("すべてのチェックに合格しました 🎉（part2068）")
