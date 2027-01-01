// smoke パート2457（BS54 u13 6枚9面＋部品 F54A-5・F54A-7・F54A-8・F54A-9）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    putOnField,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveCost } from "../../shared/cost"
import { countSymbols } from "../../shared/rules"
import type { CardData, EffectDef, GameState, RebirthDef } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN_STONE = "BS54-TX03" // 凶虎王の大創界石（緑・創界石・「大創界石」含む）
const GREEN_WORLD = "BS53-TX03" // 緑の世界（ボイドコア増加をドローに置換）
const QUEEN_FLORES = "BS53-X04" // 零騎女王クイン・フローレス
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

// テスト終了時に CARD_DB から戻せるよう、仮カードを一括登録
const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ---- 0. 負の型テスト（@ts-expect-error：必須欄漏れや別枝混入でコンパイルエラー） ----
function _typeErrorChecks(): void {
    // F54A-7: ownVoidCoreGained は excludeSelf・filter・includeBrave がすべて必須
    const _r1: RebirthDef = {
        name: "転醒",
        levels: [2],
        maxCount: 3,
        // @ts-expect-error F54A-7: includeBrave は必須
        when: [{ on: "ownVoidCoreGained", excludeSelf: true, filter: { kinds: ["spirit"], onlyColor: "green" } }],
        coreMove: null,
        pay: null,
    }
    const _r2: RebirthDef = {
        name: "転醒",
        levels: [2],
        maxCount: 3,
        // @ts-expect-error F54A-7: excludeSelf は必須
        when: [{ on: "ownVoidCoreGained", filter: { kinds: ["spirit"], onlyColor: "green" }, includeBrave: true }],
        coreMove: null,
        pay: null,
    }
    const _r3: RebirthDef = {
        name: "転醒",
        levels: [2],
        maxCount: 3,
        // @ts-expect-error BS54-032: ownBlocksOrRefreshed に filter は必須
        when: [{ on: "ownBlocksOrRefreshed" }],
        coreMove: null,
        pay: null,
    }
    // F54A-8: pierceGrant 新枝は phaseTurn / sourceFilter / includeBraveSource がすべて必須
    // @ts-expect-error F54A-8: includeBraveSource は必須
    const _p1: EffectDef = {
        id: "T-P1",
        kind: "pierceGrant",
        levels: [2],
        categories: ["bounceToHand", "bounceToDeck"],
        phaseTurn: { phase: "attack", turn: "own" },
        sourceFilter: { kinds: ["spirit"], family: "氷姫", onlyColor: "white" },
    }
    const _p2: EffectDef = {
        id: "T-P2",
        kind: "pierceGrant",
        levels: [2],
        categories: ["bounceToHand"],
        pierce: { stoppedOnlyBy: [] },
        // @ts-expect-error F54A-8: 旧枝に includeBraveSource は書けない
        when: "ownAttackStep",
        onlyColor: "white",
        includeBraveSource: true,
    }
    // F54A-9: stealOpponentSymbols は levels / phaseTurn / filter がすべて必須
    // @ts-expect-error F54A-9: filter は必須
    const _s1: EffectDef = {
        id: "T-S1",
        kind: "stealOpponentSymbols",
        levels: [1, 2],
        phaseTurn: { turn: "own" },
    }
    // @ts-expect-error F54A-9: phaseTurn は必須
    const _s2: EffectDef = {
        id: "T-S2",
        kind: "stealOpponentSymbols",
        levels: [1, 2],
        filter: { kinds: ["spirit"], family: "時冠" },
    }
    void [_r1, _r2, _r3, _p1, _p2, _s1, _s2]
}
void _typeErrorChecks

// ---- テスト用仮カード ----
const RED_STONE = reg({
    cardId: "T2457-RED-STONE",
    name: "赤の仮創界石",
    type: "nexus",
    nexusKind: "creationStone",
    unseal: { on: "voidCoreBySpirit", family: "起幻" },
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["創界石"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    effects: [],
})
const BLUE_STONE = reg({
    cardId: "T2457-BLUE-STONE",
    name: "青の仮創界石",
    type: "nexus",
    nexusKind: "creationStone",
    unseal: { on: "voidCoreBySpirit", family: "起幻" },
    colors: ["blue"],
    cost: 2,
    reduction: [],
    family: ["創界石"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: [],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    effects: [],
})
const WHITE_STONE_B = reg({
    cardId: "T2457-WHITE-STONE_B",
    name: "白の仮創界石裏",
    type: "spirit",
    colors: ["white"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["white"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    effects: [],
    face: "back",
    frontFace: "T2457-WHITE-STONE",
    countOnFlip: 1,
})
const WHITE_STONE = reg({
    cardId: "T2457-WHITE-STONE",
    name: "白の仮創界石",
    type: "nexus",
    nexusKind: "creationStone",
    unseal: { on: "voidCoreBySpirit", family: "起幻" },
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: ["創界石"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    effects: [],
    face: "front",
    backFace: WHITE_STONE_B,
    rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
})
const NORMAL_NX = reg({
    cardId: "T2457-NORMAL-NX",
    name: "仮通常ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 2,
    reduction: ["red"],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const NORMAL_WHITE_NX = reg({
    cardId: "T2457-NORMAL-WHITE-NX",
    name: "白の通常ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
const GW_NX = reg({
    cardId: "T2457-GW",
    name: "仮創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
    coreLimit: null,
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2457-GW-tenshin",
            kind: "activated",
            levels: [1],
            timing: "main",
            action: { type: "tenshin", bp: 8000, until: "turn" },
        },
    ],
})
const VOID_BLOCK_NX = reg({
    cardId: "T2457-VOID-BLOCK",
    name: "ボイド増加封じネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2457-VOID-BLOCK-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "noVoidCoreGainByEffect", side: "both" },
        },
    ],
})
const VOID_WATCH_SP = reg({
    cardId: "T2457-VOID-WATCH",
    name: "ボイド増加反応スピリット",
    type: "spirit",
    colors: ["green"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2457-VOID-WATCH-e1",
            kind: "fieldEvent",
            levels: [1],
            event: "coresGainedFromVoid",
            action: { type: "draw", count: 1 },
        },
    ],
})

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turn = 2
    return s
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function pickOption(s: GameState, pid: "p1" | "p2", substr: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", `option 選択待ちであるべき (${substr}, 実際=${pc?.kind})`)
    const found = (pc?.options ?? []).find((o) => o.includes(substr))
    assert(found !== undefined, `選択肢「${substr}」が存在する: ${JSON.stringify(pc?.options)}`)
    const err = act(s, pid, { type: "resolveChoice", option: found! })
    assert(err === null, `option 確定成功 (${substr}): ${err ?? ""}`)
}

function pickTargets(s: GameState, pid: "p1" | "p2", ids: string[]): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "target", `target 選択待ちであるべき (実際=${pc?.kind})`)
    const err = ids.length === 0
        ? act(s, pid, { type: "resolveChoice" })
        : act(s, pid, { type: "resolveChoice", instanceId: ids[0]! })
    assert(err === null, `target 確定成功: ${err ?? ""}`)
}

// ============================================================
// 1. BS54-007 / BS54-007_B 風龍フェブラーニカ / 颶風龍フェブラーニカ
// ============================================================
console.log("=== 1. BS54-007 / BS54-007_B ===")
{
    // 1-1: 召喚時：赤の創界石にボイドからコア+1（ボイド増加禁止下でも置け、増加誘発もしない・任意で断れる・緑創界石や通常ネクサスは無視）
    const s = makeGame("u13-007-1", true)
    s.players.p1.reserve = 10
    s.players.p1.hand.push("BS54-007")
    const rStone = putOnField(s, "p1", RED_STONE, 0)
    const gStone = putOnField(s, "p1", GREEN_STONE, 0)
    const normNx = putOnField(s, "p1", NORMAL_NX, 0)
    putOnField(s, "p2", VOID_BLOCK_NX, 0)
    putOnField(s, "p1", VOID_WATCH_SP, 1)
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "summon", cores: 1, handIndex: s.players.p1.hand.length - 1 }) === null, "BS54-007 召喚成功")
    if (s.pendingChoice?.kind === "option") pickOption(s, "p1", "発動する")
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice?.candidates?.includes(rStone.instanceId) === true, "赤の創界石が候補")
        assert(s.pendingChoice?.candidates?.includes(gStone.instanceId) === false, "緑の創界石は候補外")
        assert(s.pendingChoice?.candidates?.includes(normNx.instanceId) === false, "通常ネクサスは候補外")
        pickTargets(s, "p1", [rStone.instanceId])
    }
    assert(rStone.cores === 1, `ボイド増加禁止下でも赤創界石にコア+1 (got ${rStone.cores})`)
    assert(s.players.p1.hand.length === handBefore - 1, "創界石へのコア置きでボイド増加誘発しない")

    // 任意で断れる
    const sDecl = makeGame("u13-007-1b", true)
    sDecl.players.p1.reserve = 10
    sDecl.players.p1.hand.push("BS54-007")
    const rStone2 = putOnField(sDecl, "p1", RED_STONE, 0)
    act(sDecl, "p1", { type: "summon", cores: 1, handIndex: sDecl.players.p1.hand.length - 1 })
    if (sDecl.pendingChoice?.kind === "option") act(sDecl, "p1", { type: "resolveChoice" })
    else if (sDecl.pendingChoice?.kind === "target") pickTargets(sDecl, "p1", [])
    assert(rStone2.cores === 0, "BS54-007 召喚時を断ればコアは増えない")
}
{
    // 1-2 & 1-3 & 1-4: アタック時 BP7000以下3体破壊＋破壊枚数ドロー → 手札3→5で《転醒》→ 転醒時相手通常ネクサス3つ破壊 → 同アタックでは裏アタック時不発、次アタックLv2で15000以下破壊
    const sp7000 = reg({
        cardId: "T2457-SP7000",
        name: "BP7000スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const sp8000 = reg({
        cardId: "T2457-SP8000",
        name: "BP8000スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const sp7000RedArmor = reg({
        cardId: "T2457-SP7000-ARMOR",
        name: "赤耐性BP7000",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-SP7000-ARMOR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["red"] }],
    })
    const sp15000 = reg({
        cardId: "T2457-SP15000",
        name: "BP15000スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 15000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const s = makeGame("u13-007-2", true)
    s.phase = "attack"
    s.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA] // 手札3枚
    const feb = putOnField(s, "p1", "BS54-007", 3) // Lv2
    const t1 = putOnField(s, "p2", sp7000, 1)
    const t2 = putOnField(s, "p2", sp7000, 1)
    const tArm = putOnField(s, "p2", sp7000RedArmor, 1)
    const t8k = putOnField(s, "p2", sp8000, 1)
    const n1 = putOnField(s, "p2", NORMAL_NX, 0)
    const n2 = putOnField(s, "p2", NORMAL_NX, 0)
    const nGw = putOnField(s, "p2", GW_NX, 0)
    const nStone = putOnField(s, "p2", RED_STONE, 0)

    assert(act(s, "p1", { type: "attack", instanceId: feb.instanceId }) === null, "BS54-007 アタック成功")
    // #2 アタック時と転醒が同時誘発 → 順番選択で #2（風龍フェブラーニカ）を先に解決
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("風龍フェブラーニカ"))) {
        pickOption(s, "p1", "風龍フェブラーニカ")
    }
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発動する")) {
        pickOption(s, "p1", "発動する")
    }
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("はい"))) {
        pickOption(s, "p1", "発動する")
    }
    assert(s.pendingChoice?.kind === "target", "BS54-007 #2 破壊対象選択待ち")
    assert(s.pendingChoice?.candidates?.includes(t8k.instanceId) === false, "BP8000は候補外")
    assert(s.pendingChoice?.candidates?.includes(tArm.instanceId) === false, "赤装甲スピリットは候補外")
    pickTargets(s, "p1", [t1.instanceId])
    pickTargets(s, "p1", [t2.instanceId])
    if (s.pendingChoice?.kind === "target") pickTargets(s, "p1", [])
    assert(s.players.p1.hand.length === 5, `2体破壊で2ドロー→手札5枚 (got ${s.players.p1.hand.length})`)
    // 手札が5枚になったので解決時チェックで《転醒》可能
    assert(s.pendingChoice?.kind === "option", "手札5枚で BS54-007 転醒待ち")
    pickOption(s, "p1", "転醒")
    assert(feb.cardId === "BS54-007_B", "BS54-007_B に裏返った")
    assert(s.players.p1.count === 1, "カウント+1")
    // 転醒時：相手ネクサス3つまで破壊（創界神・創界石は対象外）
    assert(s.pendingChoice?.kind === "target", "BS54-007_B 転醒時ネクサス破壊対象選択")
    assert(s.pendingChoice?.candidates?.includes(nGw.instanceId) === false, "創界神は対象外")
    assert(s.pendingChoice?.candidates?.includes(nStone.instanceId) === false, "創界石は対象外")
    pickTargets(s, "p1", [n1.instanceId])
    if (s.pendingChoice?.kind === "target") pickTargets(s, "p1", [n2.instanceId])
    if (s.pendingChoice?.kind === "target") pickTargets(s, "p1", [])
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.creationStones.length === 1, "通常ネクサス2つ破壊、創界神と創界石が残る")
    // 同じアタックでは裏面の「アタック時」は出ない
    assert(s.pendingChoice === null, "転醒した同アタックで裏面アタック時は誘発しない")

    // 次のアタック：Lv1では不発、Lv2でBP15000以下破壊
    const sB1 = makeGame("u13-007-B-lv1", false)
    sB1.phase = "attack"
    const febB1 = putOnField(sB1, "p1", "BS54-007_B", 1) // Lv1 (Lv2は3コア)
    putOnField(sB1, "p2", sp15000, 1)
    act(sB1, "p1", { type: "attack", instanceId: febB1.instanceId })
    assert(sB1.players.p2.field.spirits.length === 1, "BS54-007_B Lv1 アタック時は不発")

    const sB2 = makeGame("u13-007-B-lv2", false)
    sB2.phase = "attack"
    const febB2 = putOnField(sB2, "p1", "BS54-007_B", 3) // Lv2
    putOnField(sB2, "p2", sp15000, 1)
    act(sB2, "p1", { type: "attack", instanceId: febB2.instanceId })
    assert(sB2.players.p2.field.spirits.length === 0, "BS54-007_B Lv2 アタック時でBP15000破壊")

    // 手札4枚では転醒しない
    const sNoFlip = makeGame("u13-007-hand4", false)
    sNoFlip.phase = "attack"
    sNoFlip.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    const feb4 = putOnField(sNoFlip, "p1", "BS54-007", 3)
    act(sNoFlip, "p1", { type: "attack", instanceId: feb4.instanceId })
    assert(feb4.cardId === "BS54-007", "手札4枚以下では転醒しない")
}

// ============================================================
// 2. BS54-009 雷の四天王サカターノ・ベア
// ============================================================
console.log("=== 2. BS54-009 ===")
{
    const oppSummonSp = reg({
        cardId: "T2457-OPP-SUMMON",
        name: "召喚時ありスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-OPP-SUMMON-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    })
    const oppDeployNx = reg({
        cardId: "T2457-OPP-DEPLOY-NX",
        name: "配置時ありネクサス",
        type: "nexus",
    nexusKind: "normal",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-OPP-DEPLOY-NX-e1", kind: "triggered", trigger: "onDeploy", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    })
    const oppOnDestroySp = reg({
        cardId: "T2457-OPP-ONDESTROY",
        name: "破壊時ドロー10000",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-OPP-ONDESTROY-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    })
    const opp11000 = reg({
        cardId: "T2457-OPP-11000",
        name: "BP11000",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 11000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })

    // 2-1: 相手のスピリット召喚時効果発揮後バースト → 相手通常ネクサス2つ破壊＋召喚 → 召喚時で赤創界石+1 & BP10000破壊（破壊時効果発揮させない）
    const s = makeGame("u13-009-1", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.reserve = 10
    s.players.p1.burst = "BS54-009"
    const rStone = putOnField(s, "p1", RED_STONE, 0)
    putOnField(s, "p2", NORMAL_NX, 0)
    putOnField(s, "p2", NORMAL_NX, 0)
    putOnField(s, "p2", RED_STONE, 0)
    putOnField(s, "p2", GW_NX, 0)
    putOnField(s, "p2", oppOnDestroySp, 1)
    s.players.p2.hand.push(oppSummonSp)
    const p2HandBefore = s.players.p2.hand.length
    assert(act(s, "p2", { type: "summon", cores: 1, handIndex: s.players.p2.hand.length - 1 }) === null, "相手召喚時スピリット召喚")
    assert(s.pendingChoice?.kind === "option", "BS54-009 バースト発動確認待ち")
    pickOption(s, "p1", "発動")
    for (let _i = 0; _i < 10 && s.pendingChoice; _i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") pickTargets(s, pc.pid, (pc.candidates ?? []).slice(0, 1))
        else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS54-009"), "BS54-009 バースト召喚された")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.field.creationStones.length === 1 && s.players.p2.field.grandwalkers.length === 1, "通常ネクサス2つ破壊、創界石と創界神は残る")
    assert(rStone.cores === 1, "BS54-009 召喚時で赤創界石にコア+1")
    assert(s.players.p2.field.spirits.every((x) => x.cardId !== oppOnDestroySp), "BP10000破壊された")
    // 破壊時2ドローが封じられている（召喚した1枚分-1 + 召喚時1ドロー = プラマイ0）
    assert(s.players.p2.hand.length === p2HandBefore, `破壊時効果が封じられた (expected ${p2HandBefore}, got ${s.players.p2.hand.length})`)

    // 2-2: 相手のネクサス配置時効果発揮後でもバーストが開く
    const sNx = makeGame("u13-009-2", true)
    sNx.turnPlayer = "p2"
    sNx.priorityPlayer = "p2"
    sNx.players.p2.reserve = 10
    sNx.players.p1.burst = "BS54-009"
    sNx.players.p2.hand.push(oppDeployNx)
    assert(act(sNx, "p2", { type: "setNexus", handIndex: sNx.players.p2.hand.length - 1 }) === null, "相手配置時ネクサス配置")
    assert(sNx.pendingChoice?.kind === "option", "ネクサス配置時効果発揮後にも BS54-009 バースト待ち")

    // 2-3: バニラ召喚ではバーストは開かない
    const sVan = makeGame("u13-009-3", false)
    sVan.turnPlayer = "p2"
    sVan.priorityPlayer = "p2"
    sVan.players.p2.reserve = 10
    sVan.players.p1.burst = "BS54-009"
    sVan.players.p2.hand.push(RED_VANILLA)
    act(sVan, "p2", { type: "summon", cores: 1, handIndex: sVan.players.p2.hand.length - 1 })
    assert(sVan.pendingChoice === null, "召喚時効果なしスピリットではバースト不発")

    // 2-4: 赤創界石なしでも召喚時BP10000破壊は動き、BP11000は破壊されない
    const sNoStone = makeGame("u13-009-4", false)
    sNoStone.players.p1.reserve = 10
    sNoStone.players.p1.hand.push("BS54-009")
    putOnField(sNoStone, "p2", opp11000, 1)
    act(sNoStone, "p1", { type: "summon", cores: 1, handIndex: sNoStone.players.p1.hand.length - 1 })
    assert(sNoStone.players.p2.field.spirits.length === 1, "BP11000は破壊されない")

    // 2-5: Lv2アタック時1ドロー（Lv1不発）
    const sAtk1 = makeGame("u13-009-5a", false)
    sAtk1.phase = "attack"
    const bear1 = putOnField(sAtk1, "p1", "BS54-009", 1) // Lv1
    const h1 = sAtk1.players.p1.hand.length
    act(sAtk1, "p1", { type: "attack", instanceId: bear1.instanceId })
    assert(sAtk1.players.p1.hand.length === h1, "BS54-009 Lv1 アタック時ドロー不発")

    const sAtk2 = makeGame("u13-009-5b", false)
    sAtk2.phase = "attack"
    const bear2 = putOnField(sAtk2, "p1", "BS54-009", 3) // Lv2
    const h2 = sAtk2.players.p1.hand.length
    act(sAtk2, "p1", { type: "attack", instanceId: bear2.instanceId })
    assert(sAtk2.players.p1.hand.length === h2 + 1, "BS54-009 Lv2 アタック時1ドロー")
}

// ============================================================
// 3. BS54-010 雷の覇王ライコウ・ドラゴン（F54A-5 含む）
// ============================================================
console.log("=== 3. BS54-010 ===")
{
    const ryujin = reg({
        cardId: "T2457-RYUJIN",
        name: "仮竜人スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-RYUJIN-e1",
                kind: "activated",
                levels: [1],
                timing: "main",
                action: { type: "destroy", count: 1, nexus: "only" },
            },
        ],
    })
    const ryujinAccel = reg({
        cardId: "T2457-RYUJIN-ACCEL",
        name: "仮竜人アクセル",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-RYUJIN-ACCEL-e1",
                kind: "handActivated",
                timing: "main",
                cost: { pay: 1, reduction: [] },
                asSpiritEffect: true,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "destroy", count: 1, nexus: "only" },
                        { type: "redirectUsedMagic", to: "tegamoto" },
                    ],
                },
            },
        ],
    })
    const oppBounceMagic = reg({
        cardId: "T2457-BOUNCE-M",
        name: "仮バウンスマジック",
        type: "magic",
        colors: ["white"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-BOUNCE-M-e1", kind: "magic", timing: "main", action: { type: "return", to: "hand", count: 1 } }],
    })
    const oppDestroyMagic = reg({
        cardId: "T2457-DESTROY-M",
        name: "仮破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-DESTROY-M-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1 } }],
    })
    const opp2Sym = reg({
        cardId: "T2457-2SYM",
        name: "2シンボルスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const oppOnDestroyNx = reg({
        cardId: "T2457-ONDESTROY-NX",
        name: "破壊時ドローネクサス",
        type: "nexus",
    nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-ONDESTROY-NX-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    })
    const oppBattleDestroySp = reg({
        cardId: "T2457-BDESTROY-SP",
        name: "BP2000破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-BDESTROY-SP-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    })

    // 3-1: 相手効果で竜人スピリット破壊 → 手札から1コスト召喚（Q8487 同名ターン1制限）＋召喚時1シンボル破壊＆赤創界石+1
    const s = makeGame("u13-010-1", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    putOnField(s, "p1", ryujin, 1)
    putOnField(s, "p1", ryujin, 1)
    const rStone = putOnField(s, "p1", RED_STONE, 0)
    putOnField(s, "p2", RED_VANILLA, 1) // 1シンボル
    putOnField(s, "p2", opp2Sym, 1) // 2シンボル（対象外）
    s.players.p1.hand.push("BS54-010", "BS54-010")
    s.players.p2.hand.push(oppDestroyMagic, oppDestroyMagic)
    const p1ResBefore = s.players.p1.reserve
    const ry1Inst = s.players.p1.field.spirits[0]!
    act(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1 })
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2") pickTargets(s, "p2", [ry1Inst.instanceId])
    assert(s.pendingChoice?.kind === "option", "BS54-010 1コスト召喚確認待ち")
    pickOption(s, "p1", "召喚")
    for (let _i = 0; _i < 10 && s.pendingChoice; _i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") pickTargets(s, pc.pid, (pc.candidates ?? []).slice(0, 1))
        else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS54-010"), "BS54-010 が手札から召喚された")
    assert(s.players.p1.reserve === p1ResBefore - 1, "1コスト支払い＋維持コア1個（破壊された竜人の1コア回収込み）")
    assert(rStone.cores === 1, "召喚時で赤創界石にコア+1")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === opp2Sym, "1シンボル破壊、2シンボルは残る")
    // Q8487: 同じターンに2体目の竜人が破壊されても2枚目は召喚できない
    const ry2Inst = s.players.p1.field.spirits.find((x) => x.cardId === ryujin)!
    act(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1 })
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2") pickTargets(s, "p2", [ry2Inst.instanceId])
    assert(s.pendingChoice === null, "Q8487: 同名ターン1回制限で2枚目の BS54-010 は誘発しない")

    // 3-2: Q8489 場にいる BS54-010 自身が相手効果で手札に戻ったとき、戻った自身を1コスト召喚できる
    const sBounce = makeGame("u13-010-q8489", true)
    sBounce.turnPlayer = "p2"
    sBounce.priorityPlayer = "p2"
    sBounce.players.p1.reserve = 10
    sBounce.players.p2.reserve = 10
    putOnField(sBounce, "p1", "BS54-010", 1)
    sBounce.players.p2.hand.push(oppBounceMagic)
    assert(act(sBounce, "p2", { type: "castMagic", handIndex: sBounce.players.p2.hand.length - 1 }) === null, "相手バウンスマジック成功")
    if (sBounce.pendingChoice?.kind === "target" && sBounce.pendingChoice.pid === "p2") pickTargets(sBounce, "p2", [sBounce.players.p1.field.spirits[0]!.instanceId])
    assert(sBounce.pendingChoice?.kind === "option", "Q8489: 自身バウンスで1コスト召喚確認待ち")
    pickOption(sBounce, "p1", "召喚")
    for (let _k = 0; _k < 5 && sBounce.pendingChoice; _k++) {
        const pc = sBounce.pendingChoice
        if (pc.kind === "option") act(sBounce, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") pickTargets(sBounce, pc.pid, (pc.candidates ?? []).slice(0, 1))
        else break
    }
    assert(sBounce.players.p1.field.spirits.some((x) => x.cardId === "BS54-010"), "Q8489: バウンスされた自身が1コスト再召喚された")

    // 3-3: F54A-5（Lv2+）：系統「竜人」スピリットの効果で相手ネクサス破壊時、破壊時効果を発揮させない
    const sNx = makeGame("u13-010-f54a5-nx", false)
    putOnField(sNx, "p1", "BS54-010", 3) // Lv2
    const ry = putOnField(sNx, "p1", ryujin, 1)
    putOnField(sNx, "p2", oppOnDestroyNx, 0)
    const p2h = sNx.players.p2.hand.length
    assert(act(sNx, "p1", { type: "activateAbility", instanceId: ry.instanceId, effectId: `${ryujin}-e1` }) === null, "竜人効果で相手ネクサス破壊")
    assert(sNx.players.p2.field.nexuses.length === 0, "相手ネクサス破壊された")
    assert(sNx.players.p2.hand.length === p2h, `F54A-5: ネクサスの破壊時2ドローが封じられた (expected ${p2h}, got ${sNx.players.p2.hand.length})`)

    // 3-4: F54A-5 Lv1 では封じられない（ネクサス破壊時2ドローが発動）
    const sNxLv1 = makeGame("u13-010-f54a5-lv1", false)
    putOnField(sNxLv1, "p1", "BS54-010", 1) // Lv1
    const ry1 = putOnField(sNxLv1, "p1", ryujin, 1)
    putOnField(sNxLv1, "p2", oppOnDestroyNx, 0)
    const p2h1 = sNxLv1.players.p2.hand.length
    act(sNxLv1, "p1", { type: "activateAbility", instanceId: ry1.instanceId, effectId: `${ryujin}-e1` })
    assert(sNxLv1.players.p2.hand.length === p2h1 + 2, "Lv1ではネクサス破壊時効果は封じられない")

    // 3-5: F54A-5 バトル破壊でも破壊時効果を発揮させない
    const sBat = makeGame("u13-010-f54a5-battle", false)
    sBat.phase = "attack"
    putOnField(sBat, "p1", "BS54-010", 3) // Lv2
    const atkRy = putOnField(sBat, "p1", ryujin, 1) // BP8000
    const blkSp = putOnField(sBat, "p2", oppBattleDestroySp, 1) // BP2000 破壊時2ドロー
    const p2hb = sBat.players.p2.hand.length
    act(sBat, "p1", { type: "attack", instanceId: atkRy.instanceId })
    passBothFlash(sBat)
    act(sBat, "p2", { type: "block", instanceId: blkSp.instanceId })
    passBothFlash(sBat)
    assert(sBat.players.p2.field.spirits.length === 0, "バトルで相手スピリット破壊")
    assert(sBat.players.p2.hand.length === p2hb, "F54A-5: バトル破壊でも破壊時効果が封じられた")

    // 3-6: Q8488 手札の竜人【アクセル】での破壊は「スピリット」ではないため封じられない
    const sAcc = makeGame("u13-010-q8488", false)
    sAcc.players.p1.reserve = 10
    putOnField(sAcc, "p1", "BS54-010", 3) // Lv2
    putOnField(sAcc, "p2", oppOnDestroyNx, 0)
    sAcc.players.p1.hand.push(ryujinAccel)
    const p2ha = sAcc.players.p2.hand.length
    assert(act(sAcc, "p1", { type: "useHandAbility", handIndex: sAcc.players.p1.hand.length - 1, effectId: `${ryujinAccel}-e1` }) === null, "竜人アクセル使用")
    assert(sAcc.players.p2.field.nexuses.length === 0, "アクセルで相手ネクサス破壊")
    assert(sAcc.players.p2.hand.length === p2ha + 2, "Q8488: 手札の竜人アクセルでは破壊時効果は封じられない")
}

// ============================================================
// 4. BS54-024 / BS54-024_B ラフレシアン / ラフレオン（F54A-7 含む）
// ============================================================
console.log("=== 4. BS54-024 / BS54-024_B ===")
{
    const greenKigenVoid = reg({
        cardId: "T2457-G-KIGEN-VOID",
        name: "緑1色起幻コア増",
        type: "spirit",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-G-KIGEN-VOID-e1",
                kind: "activated",
                levels: [1],
                timing: "main",
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    })
    const multiKigenVoid = reg({
        cardId: "T2457-RG-KIGEN-VOID",
        name: "赤緑起幻コア増",
        type: "spirit",
        colors: ["red", "green"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-RG-KIGEN-VOID-e1",
                kind: "activated",
                levels: [1],
                timing: "main",
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    })
    const greenKigenBrave = reg({
        cardId: "T2457-G-KIGEN-BRAVE",
        name: "緑1色起幻ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-G-KIGEN-BRAVE-e1",
                kind: "activated",
                levels: [1],
                timing: "main",
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
            {
                id: "T2457-G-KIGEN-BRAVE-e2",
                kind: "activated",
                whileCombined: true,
                levels: [1],
                timing: "main",
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    })
    const juma5 = reg({
        cardId: "T2457-JUMA5",
        name: "コスト5樹魔",
        type: "spirit",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const juma4 = reg({
        cardId: "T2457-JUMA4",
        name: "コスト4樹魔",
        type: "spirit",
        colors: ["green"],
        cost: 4,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })

    // 4-1: 召喚時：緑創界石なし→+1個、あり→+2個（かつ自身増加では転醒しない）
    const sNo = makeGame("u13-024-1a", false)
    sNo.players.p1.reserve = 10
    sNo.players.p1.hand.push("BS54-024")
    act(sNo, "p1", { type: "summon", cores: 1, handIndex: sNo.players.p1.hand.length - 1 })
    const rafNo = sNo.players.p1.field.spirits.find((x) => x.cardId === "BS54-024")!
    assert(rafNo.cores === 2, `緑創界石なしで維持1+召喚時1=2個 (got ${rafNo.cores})`)

    const sYes = makeGame("u13-024-1b", false)
    sYes.players.p1.reserve = 10
    putOnField(sYes, "p1", GREEN_STONE, 0)
    sYes.players.p1.hand.push("BS54-024")
    act(sYes, "p1", { type: "summon", cores: 1, handIndex: sYes.players.p1.hand.length - 1 })
    const rafYes = sYes.players.p1.field.spirits.find((x) => x.cardId === "BS54-024")!
    assert(rafYes.cores === 3, `緑創界石ありで維持1+召喚時2=3個 (got ${rafYes.cores})`)
    assert(sYes.pendingChoice === null, "自身の召喚時コア増加では転醒しない (excludeSelf)")

    // 4-2: F54A-7 他の緑1色起幻スピリットのボイドコア増加で転醒 → 転醒時コスト5/6/7樹魔を1コスト召喚（コスト4は候補外）
    const sFlip = makeGame("u13-024-flip", true)
    sFlip.players.p1.reserve = 10
    const raf = putOnField(sFlip, "p1", "BS54-024", 3) // Lv2
    const helper = putOnField(sFlip, "p1", greenKigenVoid, 1)
    sFlip.players.p1.hand = [juma4, juma5]
    assert(act(sFlip, "p1", { type: "activateAbility", instanceId: helper.instanceId, effectId: `${greenKigenVoid}-e1` }) === null, "緑1色起幻でボイドコア増加")
    assert(sFlip.pendingChoice?.kind === "option", "BS54-024 転醒待ち")
    pickOption(sFlip, "p1", "転醒")
    assert(raf.cardId === "BS54-024_B", "BS54-024_B に裏返った")
    // 転醒時：コスト5樹魔を1コスト召喚（コスト4は選べない）
    if (sFlip.pendingChoice?.kind === "option" && sFlip.pendingChoice.options?.includes("発動する")) {
        pickOption(sFlip, "p1", "発動する")
    }
    if (sFlip.pendingChoice?.kind === "card" || sFlip.pendingChoice?.kind === "option") {
        if (sFlip.pendingChoice.kind === "card") {
            const idx5 = sFlip.players.p1.hand.indexOf(juma5)
            const idx4 = sFlip.players.p1.hand.indexOf(juma4)
            assert(sFlip.pendingChoice.cardIndices?.includes(idx5) === true, "コスト5樹魔が候補")
            assert(sFlip.pendingChoice.cardIndices?.includes(idx4) === false, "コスト4樹魔は候補外")
            act(sFlip, "p1", { type: "resolveChoice", cardIndex: idx5 })
            for (let _k = 0; _k < 5 && sFlip.pendingChoice; _k++) {
                const pc = sFlip.pendingChoice
                if (pc.kind === "option") act(sFlip, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                else break
            }
        } else {
            assert(sFlip.pendingChoice.options?.some((o) => o.includes("コスト5樹魔")) === true, "コスト5樹魔が候補")
            assert(sFlip.pendingChoice.options?.some((o) => o.includes("コスト4樹魔")) === false, "コスト4樹魔は候補外")
            pickOption(sFlip, "p1", "コスト5樹魔")
        }
    }
    assert(sFlip.players.p1.field.spirits.some((x) => x.cardId === juma5), "コスト5樹魔が召喚された")

    // 4-3: F54A-7 ブレイヴ（スピリット状態＆合体状態）のボイドコア増加でも転醒する
    const sBrSp = makeGame("u13-024-brave-sp", true)
    const rafBr1 = putOnField(sBrSp, "p1", "BS54-024", 3)
    const brSp = putOnField(sBrSp, "p1", greenKigenBrave, 1)
    act(sBrSp, "p1", { type: "activateAbility", instanceId: brSp.instanceId, effectId: `${greenKigenBrave}-e1` })
    assert(sBrSp.pendingChoice?.kind === "option", "スピリット状態の緑1色起幻ブレイヴでも転醒")
    pickOption(sBrSp, "p1", "転醒")
    assert(rafBr1.cardId === "BS54-024_B", "ブレイヴ(スピリット状態)で裏返った")

    const sBrComb = makeGame("u13-024-brave-comb", true)
    const rafBr2 = putOnField(sBrComb, "p1", "BS54-024", 3)
    const host = putOnField(sBrComb, "p1", RED_VANILLA, 1)
    const brComb = createInstance(greenKigenBrave, 0, 0)
    host.braveRefs = [{ slot: "single", instanceId: brComb.instanceId }]
    sBrComb.players.p1.field.combinedBraves.push(brComb)
    refreshLevelAsOverrides(sBrComb)
    assert(act(sBrComb, "p1", { type: "activateAbility", instanceId: brComb.instanceId, effectId: `${greenKigenBrave}-e2` }) === null, "合体ブレイヴ起動成功")
    assert(sBrComb.pendingChoice?.kind === "option", "合体中の緑1色起幻ブレイヴでも転醒")
    pickOption(sBrComb, "p1", "転醒")
    assert(rafBr2.cardId === "BS54-024_B", "ブレイヴ(合体中)で裏返った")

    // 4-4: 動かない場面（Q8502 緑の世界ドロー置換・多色起幻・Lv1・カウント4）
    const sQ8502 = makeGame("u13-024-q8502", false)
    putOnField(sQ8502, "p1", "BS54-024", 3)
    putOnField(sQ8502, "p1", GREEN_WORLD, 1) // 相手が緑の世界を配置（置換）
    const h8502 = putOnField(sQ8502, "p1", greenKigenVoid, 1)
    act(sQ8502, "p1", { type: "activateAbility", instanceId: h8502.instanceId, effectId: `${greenKigenVoid}-e1` })
    // 緑の世界でドローに置換された場合、転醒は起きない
    assert(sQ8502.players.p1.field.spirits.every((x) => x.cardId !== "BS54-024_B"), "Q8502: 緑の世界でドロー置換時は転醒しない")

    const sMulti = makeGame("u13-024-multi", false)
    putOnField(sMulti, "p1", "BS54-024", 3)
    const hm = putOnField(sMulti, "p1", multiKigenVoid, 1)
    act(sMulti, "p1", { type: "activateAbility", instanceId: hm.instanceId, effectId: `${multiKigenVoid}-e1` })
    assert(sMulti.pendingChoice === null, "多色起幻スピリットでは転醒しない")

    // 4-5: BS54-024_B Lv2アタック時：自分の樹魔スピリットにボイドからコア+1（Lv1不発）
    const sB2 = makeGame("u13-024-B-atk", false)
    sB2.phase = "attack"
    const rafB = putOnField(sB2, "p1", "BS54-024_B", 3) // Lv2
    const jSp = putOnField(sB2, "p1", juma5, 1)
    act(sB2, "p1", { type: "attack", instanceId: rafB.instanceId })
    assert(rafB.cores + jSp.cores === 5, `BS54-024_B Lv2 アタック時で樹魔にコア+1 (got ${rafB.cores + jSp.cores})`)
}

// ============================================================
// 5. BS54-032 / BS54-032_B 零華の姫君ミロスラーヴァ / 氷翼零装ミロスラーヴァ（F54A-8 含む）
// ============================================================
console.log("=== 5. BS54-032 / BS54-032_B ===")
{
    const whiteSp = reg({
        cardId: "T2457-W-SP",
        name: "白1色スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const multiWhiteSp = reg({
        cardId: "T2457-RW-SP",
        name: "赤白スピリット",
        type: "spirit",
        colors: ["red", "white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const icePrincessDeckBounce = reg({
        cardId: "T2457-ICE-DECKBOUNCE",
        name: "白1色氷姫デッキバウンス",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-ICE-DECKBOUNCE-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "return", to: "deckBottom", count: 1 },
            },
        ],
    })
    const icePrincessBrave = reg({
        cardId: "T2457-ICE-BRAVE",
        name: "白1色氷姫ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-ICE-BRAVE-e1",
                kind: "activated",
                whileCombined: true,
                levels: [1],
                timing: "flash",
                action: { type: "return", to: "deckTop", count: 1 },
            },
        ],
    })
    const whiteArmorOpp = reg({
        cardId: "T2457-OPP-WARMOR",
        name: "重装甲白スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-OPP-WARMOR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["white"] }],
    })
    const stayOnFieldOpp = reg({
        cardId: "T2457-OPP-STAY",
        name: "残存スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2457-OPP-STAY-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "self",
                optional: true,
                when: { byOpponentEffect: true },
                alsoOnReturn: "leave",
                cost: { handDiscardOne: true },
                revived: { rested: true },
            },
        ],
    })

    // 5-1: 召喚時4枚オープン → 「零騎女王クイン・フローレス」回収＋白の転醒ネクサス（白創界石・0コア配置）を無料配置＋残りデッキ下
    const sOpen = makeGame("u13-032-1", false)
    sOpen.players.p1.reserve = 10
    sOpen.players.p1.deck = [QUEEN_FLORES, WHITE_STONE, NORMAL_WHITE_NX, RED_VANILLA, RED_VANILLA]
    sOpen.players.p1.hand.push("BS54-032")
    assert(act(sOpen, "p1", { type: "summon", cores: 1, handIndex: sOpen.players.p1.hand.length - 1 }) === null, "BS54-032 召喚")
    if (sOpen.pendingChoice?.kind === "option") pickOption(sOpen, "p1", "オープン")
    // 白の転醒ネクサスを配置するか選択が出る場合
    if (sOpen.pendingChoice?.kind === "option") pickOption(sOpen, "p1", "白の仮創界石")
    assert(sOpen.players.p1.hand.includes(QUEEN_FLORES), "零騎女王クイン・フローレスを手札に加えた")
    const placedStone = sOpen.players.p1.field.creationStones.find((n) => n.cardId === WHITE_STONE)
    assert(placedStone !== undefined && placedStone.cores === 0, "白の転醒ネクサス（創界石）を0コアで無料配置した")
    assert(sOpen.players.p1.field.nexuses.every((n) => n.cardId !== NORMAL_WHITE_NX), "通常白ネクサスは配置されない")

    // 5-2: ブロック時オープン＋白1色ブロックで転醒（多色白ブロックでは不発・リフレッシュステップ回復では不発）
    const sBlk = makeGame("u13-032-block", true)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    sBlk.phase = "attack"
    const miro = putOnField(sBlk, "p1", "BS54-032", 3) // Lv2
    const wSp = putOnField(sBlk, "p1", whiteSp, 1)
    const atk = putOnField(sBlk, "p2", RED_VANILLA, 1)
    act(sBlk, "p2", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(sBlk)
    assert(act(sBlk, "p1", { type: "block", instanceId: wSp.instanceId }) === null, "白1色ブロック")
    assert(sBlk.pendingChoice?.kind === "option", "白1色ブロックで BS54-032 転醒待ち")
    pickOption(sBlk, "p1", "転醒")
    assert(miro.cardId === "BS54-032_B", "BS54-032_B に裏返った")

    // ブロック時のオープン（自身のブロック）：Lv1なので転醒は出ない。オープンした4枚は手札・場・デッキの下に全部残る
    {
        const sb = makeGame("u13-032-block-open", false)
        sb.turnPlayer = "p2"
        sb.priorityPlayer = "p2"
        sb.phase = "attack"
        const self = putOnField(sb, "p1", "BS54-032", 1)
        sb.players.p1.deck = [QUEEN_FLORES, RED_VANILLA, RED_VANILLA, WHITE_STONE, RED_VANILLA]
        sb.players.p1.hand = []
        const a = putOnField(sb, "p2", RED_VANILLA, 1)
        act(sb, "p2", { type: "attack", instanceId: a.instanceId })
        passBothFlash(sb)
        assert(act(sb, "p1", { type: "block", instanceId: self.instanceId }) === null, "032-e1b: 自身がブロック")
        const p = sb.players.p1
        assert(p.hand.includes(QUEEN_FLORES), "032-e1b: ブロック時のオープンで「零騎女王クイン・フローレス」を手札に加えた")
        assert(p.field.creationStones.some((n) => n.cardId === WHITE_STONE), "032-e1b: 白の転醒ネクサスを配置した")
        assert(p.deck.length === 3 && sb.revealedCards === undefined, `032-e1b: 残り2枚はデッキの下に戻る（消えない。デッキ${p.deck.length}枚）`)
    }

    // 多色白スピリットブロックでは不発
    const sMultiBlk = makeGame("u13-032-multiblk", false)
    sMultiBlk.turnPlayer = "p2"
    sMultiBlk.priorityPlayer = "p2"
    sMultiBlk.phase = "attack"
    putOnField(sMultiBlk, "p1", "BS54-032", 3)
    const rw = putOnField(sMultiBlk, "p1", multiWhiteSp, 1)
    const atk2 = putOnField(sMultiBlk, "p2", RED_VANILLA, 1)
    act(sMultiBlk, "p2", { type: "attack", instanceId: atk2.instanceId })
    passBothFlash(sMultiBlk)
    act(sMultiBlk, "p1", { type: "block", instanceId: rw.instanceId })
    assert(sMultiBlk.pendingChoice === null, "多色白スピリットのブロックでは転醒しない")

    // リフレッシュステップの回復では不発
    const sRef = makeGame("u13-032-refreshstep", false)
    sRef.turnPlayer = "p2"
    sRef.priorityPlayer = "p2"
    sRef.phase = "main"
    const miroRef = putOnField(sRef, "p1", "BS54-032", 3)
    const wRest = putOnField(sRef, "p1", whiteSp, 1)
    wRest.isRested = true
    act(sRef, "p2", { type: "endTurn" })
    assert(!wRest.isRested && miroRef.cardId === "BS54-032", "リフレッシュステップの回復では転醒しない")

    // 5-3: F54A-8（BS54-032_B Lv2 自分アタックステップ）：白1色氷姫スピリット＆ブレイヴのデッキバウンス＆手札バウンスが重装甲白を貫通
    const sPierce = makeGame("u13-032-f54a8", false)
    sPierce.phase = "attack"
    putOnField(sPierce, "p1", "BS54-032_B", 3) // Lv2
    const iceSp = putOnField(sPierce, "p1", icePrincessDeckBounce, 1)
    const armorOpp = putOnField(sPierce, "p2", whiteArmorOpp, 1)
    act(sPierce, "p1", { type: "attack", instanceId: iceSp.instanceId })
    assert(sPierce.players.p2.field.spirits.every((x) => x.instanceId !== armorOpp.instanceId), "F54A-8: 氷姫のデッキバウンスが重装甲白を貫通")
    assert(sPierce.players.p2.deck[sPierce.players.p2.deck.length - 1] === whiteArmorOpp, "相手デッキ下に戻った")

    // 合体中の白1色氷姫ブレイヴのデッキバウンスも重装甲白を貫通
    const sBrPierce = makeGame("u13-032-f54a8-brave", false)
    sBrPierce.phase = "attack"
    putOnField(sBrPierce, "p1", "BS54-032_B", 3) // Lv2
    const hostSp = putOnField(sBrPierce, "p1", RED_VANILLA, 1)
    const brInst = createInstance(icePrincessBrave, 0, 0)
    hostSp.braveRefs = [{ slot: "single", instanceId: brInst.instanceId }]
    sBrPierce.players.p1.field.combinedBraves.push(brInst)
    const armorOpp2 = putOnField(sBrPierce, "p2", whiteArmorOpp, 1)
    act(sBrPierce, "p1", { type: "attack", instanceId: hostSp.instanceId })
    // フラッシュタイミングで合体ブレイヴのデッキバウンス起動
    if (sBrPierce.priorityPlayer === "p2") act(sBrPierce, "p2", { type: "pass" })
    assert(act(sBrPierce, "p1", { type: "activateAbility", instanceId: brInst.instanceId, effectId: `${icePrincessBrave}-e1` }) === null, "合体氷姫ブレイヴ起動")
    assert(sBrPierce.players.p2.field.spirits.every((x) => x.instanceId !== armorOpp2.instanceId), "F54A-8: 合体氷姫ブレイヴのデッキバウンスも重装甲白を貫通")

    // BS54-032_B 自身のアタック時（白1色氷姫）の創界石コア+1 & 手札バウンスも重装甲白を貫通
    const sSelfAtk = makeGame("u13-032-B-atk", false)
    sSelfAtk.phase = "attack"
    const miroB = putOnField(sSelfAtk, "p1", "BS54-032_B", 3) // Lv2
    const stone = putOnField(sSelfAtk, "p1", WHITE_STONE, 0)
    const armorOpp3 = putOnField(sSelfAtk, "p2", whiteArmorOpp, 1)
    act(sSelfAtk, "p1", { type: "attack", instanceId: miroB.instanceId })
    assert(stone.cores === 1, "BS54-032_B アタック時で創界石にコア+1")
    assert(sSelfAtk.players.p2.field.spirits.every((x) => x.instanceId !== armorOpp3.instanceId), "BS54-032_B アタック時手札バウンスが重装甲白を貫通")

    // Q8509: フィールドに残る効果は貫通しない（待機後に残れる）
    const sStay = makeGame("u13-032-q8509-stay", true)
    sStay.phase = "attack"
    putOnField(sStay, "p1", "BS54-032_B", 3) // Lv2
    const iceSp2 = putOnField(sStay, "p1", icePrincessDeckBounce, 1)
    const stayOpp = putOnField(sStay, "p2", stayOnFieldOpp, 1)
    sStay.players.p2.hand.push(RED_VANILLA)
    act(sStay, "p1", { type: "attack", instanceId: iceSp2.instanceId })
    if (sStay.pendingChoice?.kind === "target" && sStay.pendingChoice.pid === "p1") pickTargets(sStay, "p1", [stayOpp.instanceId])
    assert(sStay.pendingChoice?.kind === "option" && sStay.pendingChoice.pid === "p2", "Q8509: フィールドに残る効果の選択が出る")
    pickOption(sStay, "p2", "フィールドに残る")
    if (sStay.pendingChoice?.kind === "card" && sStay.pendingChoice.pid === "p2") act(sStay, "p2", { type: "resolveChoice", cardIndex: sStay.pendingChoice.cardIndices![0]! })
    assert(sStay.players.p2.field.spirits.some((x) => x.instanceId === stayOpp.instanceId), "Q8509: 疲労してフィールドに残れた")

    // Lv1 や相手アタックステップでは貫通しない
    const sNoPierce = makeGame("u13-032-f54a8-lv1", false)
    sNoPierce.phase = "attack"
    putOnField(sNoPierce, "p1", "BS54-032_B", 1) // Lv1
    const iceSp3 = putOnField(sNoPierce, "p1", icePrincessDeckBounce, 1)
    const armorOpp4 = putOnField(sNoPierce, "p2", whiteArmorOpp, 1)
    act(sNoPierce, "p1", { type: "attack", instanceId: iceSp3.instanceId })
    assert(sNoPierce.players.p2.field.spirits.some((x) => x.instanceId === armorOpp4.instanceId), "Lv1では重装甲白を貫通しない")
}

// ============================================================
// 6. BS54-051 時計職人クロロクロロ（F54A-9 含む）
// ============================================================
console.log("=== 6. BS54-051 ===")
{
    const jikanSp = reg({
        cardId: "T2457-JIKAN",
        name: "仮時冠スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["時冠"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const jikanBlueArmor = reg({
        cardId: "T2457-JIKAN-ARMOR",
        name: "青耐性時冠",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["時冠"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-JIKAN-ARMOR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["blue"] }],
    })
    const blueMagic = reg({
        cardId: "T2457-BLUE-M",
        name: "青軽減テストマジック",
        type: "magic",
        colors: ["blue"],
        cost: 3,
        reduction: ["blue", "blue"],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2457-BLUE-M-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
    })
    const redBigStone = reg({
        cardId: "T2457-RED-BIG-STONE",
        name: "仮赤の大創界石",
        type: "nexus",
        nexusKind: "creationStone",
    unseal: { on: "voidCoreBySpirit", family: "起幻" },
        colors: ["red"],
        cost: 3,
        reduction: ["red", "red"],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    })

    // 6-1: #1「大創界石」配置時のみ赤シンボル追加（通常ネクサスでは増えない）
    const s1 = makeGame("u13-051-1", false)
    putOnField(s1, "p1", "BS54-051", 1) // 青1シンボル
    refreshLevelAsOverrides(s1)
    assert(effectiveCost(s1, "p1", getCard(redBigStone)) === 2, "大創界石配置時に赤シンボル1つ分軽減される (3→2)")
    assert(effectiveCost(s1, "p1", getCard(NORMAL_NX)) === 2, "通常赤ネクサス配置時は赤シンボルが追加されない (2のまま)")

    // 6-2: F54A-9（#2 自分ターン）：相手の時冠スピリットのシンボルを自分のものとして軽減に使い（Q8530）、相手は使えない（Q8531）
    const s2 = makeGame("u13-051-f54a9", false)
    s2.turnPlayer = "p1"
    putOnField(s2, "p1", "BS54-051", 1) // 自分の青シンボル1
    putOnField(s2, "p2", jikanSp, 1) // 相手の時冠（青シンボル1）
    putOnField(s2, "p2", RED_VANILLA, 1) // 非時冠（奪われない）
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["blue"]) === 2, `Q8530: 自分の青シンボルが 1+1=2 (got ${countSymbols(s2.players.p1, ["blue"])})`)
    assert(effectiveCost(s2, "p1", getCard(blueMagic)) === 1, "Q8530: 奪った青シンボルでコスト軽減 (3→1)")
    assert(countSymbols(s2.players.p2, ["blue"]) === 0, `Q8531: 相手の青シンボルは 0 (got ${countSymbols(s2.players.p2, ["blue"])})`)
    assert(effectiveCost(s2, "p2", getCard(blueMagic)) === 3, "Q8531: 相手は奪われた時冠のシンボルで軽減できない (3のまま)")
    assert(countSymbols(s2.players.p2, ["red"]) === 1, "非時冠の赤シンボルは奪われない")

    // 相手ターン中は奪わない
    s2.turnPlayer = "p2"
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["blue"]) === 1 && countSymbols(s2.players.p2, ["blue"]) === 1, "相手ターン中は時冠シンボルを奪わない")

    // 青耐性を持つ時冠スピリットは奪われない
    const sArm = makeGame("u13-051-armor", false)
    sArm.turnPlayer = "p1"
    putOnField(sArm, "p1", "BS54-051", 1)
    putOnField(sArm, "p2", jikanBlueArmor, 1)
    refreshLevelAsOverrides(sArm)
    assert(countSymbols(sArm.players.p1, ["blue"]) === 1 && countSymbols(sArm.players.p2, ["blue"]) === 1, "青耐性時冠のシンボルは奪われない")

    // 6-3: #3 Lv2で自分の青創界石に青シンボル+1（Lv1不発・赤創界石には付かない）
    const s3 = makeGame("u13-051-3", false)
    const ch = putOnField(s3, "p1", "BS54-051", 1) // Lv1 (Lv2は3コア)
    putOnField(s3, "p1", BLUE_STONE, 0) // 元シンボル0
    putOnField(s3, "p1", RED_STONE, 0)
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["blue"]) === 1, "Lv1では青創界石にシンボル追加されない")
    ch.cores = 3 // Lv2
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["blue"]) === 2, "Lv2で青創界石に青シンボル+1")
    assert(countSymbols(s3.players.p1, ["red"]) === 1, "赤創界石には青シンボル追加されない")
}

// 仮カードの後片付け
for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)

console.log("part2457 OK")
