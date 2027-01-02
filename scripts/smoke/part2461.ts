// smoke パート2461（BS55 u06 7枚9面＋部品 BurstAlsoOnTrigger ownSpiritAttacked）
import {
    act,
    assert,
    createGame,
    getCard,
    putOnField,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveCost, handAbilityEffectiveCost } from "../../shared/cost"
import { countSymbols } from "../../shared/rules"
import type { BurstAlsoOnTrigger } from "../../server/src/types/effectDefTrigger"
import type { CardData, GameState } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（セット中耐性バースト・Q8675）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ---- 0. 負の型テスト（@ts-expect-error：必須欄漏れ・別枝混入でコンパイルエラー） ----
function _typeErrorChecks(): void {
    // @ts-expect-error ownSpiritAttacked は minCost が必須
    const _b1: BurstAlsoOnTrigger = { kind: "ownSpiritAttacked", family: "氷姫" }
    // @ts-expect-error ownSpiritAttacked は family が必須
    const _b2: BurstAlsoOnTrigger = { kind: "ownSpiritAttacked", minCost: 6 }
    // @ts-expect-error 別枝 opponentUltimateSummoned に minCost は書けない
    const _b3: BurstAlsoOnTrigger = { kind: "opponentUltimateSummoned", minCost: 6 }
    void [_b1, _b2, _b3]
}
void _typeErrorChecks

// ---- テスト用仮カード ----
const RED_STONE = reg({
    cardId: "T2461-RED-STONE",
    name: "仮赤創界石",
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
const WHITE_STONE = reg({
    cardId: "T2461-WHITE-STONE",
    name: "仮白創界石",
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
})
const NORMAL_RED_NX = reg({
    cardId: "T2461-NORMAL-RED-NX",
    name: "仮赤通常ネクサス",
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
    effects: [],
})
const OPP_DESTROY_M = reg({
    cardId: "T2461-OPP-DESTROY-M",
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
    effects: [{ id: "T2461-OPP-DESTROY-M-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1 } }],
})
const OPP_DESTROY_SP = reg({
    cardId: "T2461-OPP-DESTROY-SP",
    name: "仮破壊スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2461-OPP-DESTROY-SP-e1",
            kind: "activated",
            levels: [1],
            timing: "main",
            action: { type: "destroy", count: 1 },
        },
        {
            id: "T2461-OPP-DESTROY-SP-e2",
            kind: "activated",
            levels: [1],
            timing: "flash",
            action: { type: "destroy", count: 1 },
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
    const err = ids.length === 0 ? act(s, pid, { type: "resolveChoice" }) : act(s, pid, { type: "resolveChoice", instanceId: ids[0]! })
    assert(err === null, `target 確定成功: ${err ?? ""}`)
}

// ============================================================
// 1. BS55-002 / BS55-002_B ドラグノ歴戦兵ゴウ・ジッダ / 無銘の墓標
// ============================================================
console.log("=== 1. BS55-002 / BS55-002_B ===")
{
    const dragnoSp = reg({
        cardId: "T2461-DRAGNO",
        name: "仮ドラグノ兵",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: ["red", "red", "red"],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const opp1SymOnDestroy = reg({
        cardId: "T2461-OPP-1SYM",
        name: "1シンボル破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2461-OPP-1SYM-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    })
    const opp2Sym = reg({
        cardId: "T2461-OPP-2SYM",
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
    const oppUlt = reg({
        cardId: "T2461-OPP-ULT",
        name: "仮アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })

    // 1-1: バトル終了時2ドロー＋トラッシュの赤創界石を無償配置（白創界石・赤通常ネクサスは候補外）
    const s1 = makeGame("u06-002-1", true)
    s1.phase = "attack"
    s1.players.p1.hand = [WHITE_STONE, NORMAL_RED_NX]
    s1.players.p1.trashCards = [RED_STONE]
    const gou = putOnField(s1, "p1", "BS55-002", 1) // Lv1
    const handBefore = s1.players.p1.hand.length
    assert(act(s1, "p1", { type: "attack", instanceId: gou.instanceId }) === null, "BS55-002 アタック")
    passBothFlash(s1)
    assert(act(s1, "p2", { type: "takeLife" }) === null, "相手ブロックせず")
    passBothFlash(s1)
    assert(s1.players.p1.hand.length === handBefore + 2, `バトル終了時2ドロー (got ${s1.players.p1.hand.length})`)
    assert(s1.pendingChoice?.kind === "option" || s1.pendingChoice?.kind === "card", "赤創界石配置の確認が出る")
    if (s1.pendingChoice?.kind === "option") pickOption(s1, "p1", "仮赤創界石")
    else if (s1.pendingChoice?.kind === "card") act(s1, "p1", { type: "resolveChoice", cardIndex: s1.pendingChoice.cardIndices![0]! })
    const placedStone = s1.players.p1.field.creationStones.find((c) => c.cardId === RED_STONE)
    assert(placedStone !== undefined && placedStone.cores === 0, "トラッシュから赤創界石を0コア配置")
    assert(s1.players.p1.field.nexuses.length === 0, "赤通常ネクサスは配置されない")

    // 1-2: Lv2 指定アタック（疲労スピリット指定可、Lv1・アルティメットは不可）
    const sDir = makeGame("u06-002-dir", false)
    sDir.phase = "attack"
    const gouLv1 = putOnField(sDir, "p1", "BS55-002", 1) // Lv1
    const oppSp = putOnField(sDir, "p2", RED_VANILLA, 1)
    oppSp.isRested = true
    const oppU = putOnField(sDir, "p2", oppUlt, 1)
    assert(act(sDir, "p1", { type: "attack", instanceId: gouLv1.instanceId, targetSpiritInstanceId: oppSp.instanceId }) !== null, "Lv1では指定アタック不可")
    gouLv1.cores = 3 // Lv2
    assert(act(sDir, "p1", { type: "attack", instanceId: gouLv1.instanceId, targetSpiritInstanceId: oppU.instanceId }) !== null, "アルティメットは指定不可")
    assert(act(sDir, "p1", { type: "attack", instanceId: gouLv1.instanceId, targetSpiritInstanceId: oppSp.instanceId }) === null, "Q8586: Lv2で疲労スピリットに指定アタック可")

    // 1-3: 転醒（カウント3以下・相手効果破壊）→ BS55-002_B 転醒時1シンボル破壊＆破壊時抑止（2シンボルは対象外）
    const sFlip = makeGame("u06-002-flip", true)
    sFlip.turnPlayer = "p2"
    sFlip.priorityPlayer = "p2"
    sFlip.players.p2.reserve = 10
    const gouF = putOnField(sFlip, "p1", "BS55-002", 1)
    const t1 = putOnField(sFlip, "p2", opp1SymOnDestroy, 1)
    const t2 = putOnField(sFlip, "p2", opp2Sym, 1)
    sFlip.players.p2.hand.push(OPP_DESTROY_M)
    const p2hBefore = sFlip.players.p2.hand.length - 1
    assert(act(sFlip, "p2", { type: "castMagic", handIndex: sFlip.players.p2.hand.length - 1 }) === null, "相手破壊マジック")
    if (sFlip.pendingChoice?.kind === "target" && sFlip.pendingChoice.pid === "p2") pickTargets(sFlip, "p2", [gouF.instanceId])
    assert(sFlip.pendingChoice?.kind === "option" && sFlip.pendingChoice.pid === "p1", "BS55-002 転醒待ち")
    pickOption(sFlip, "p1", "転醒")
    assert(gouF.cardId === "BS55-002_B", "BS55-002_B に裏返った")
    assert(sFlip.players.p1.count === 1, "カウント+1")
    if (sFlip.pendingChoice?.kind === "target") {
        assert(sFlip.pendingChoice.candidates?.includes(t1.instanceId) === true, "1シンボルが候補")
        assert(sFlip.pendingChoice.candidates?.includes(t2.instanceId) === false, "2シンボルは候補外")
        pickTargets(sFlip, "p1", [t1.instanceId])
    }
    assert(sFlip.players.p2.field.spirits.length === 1 && sFlip.players.p2.field.spirits[0]!.instanceId === t2.instanceId, "1シンボル破壊・2シンボル残存")
    assert(sFlip.players.p2.hand.length === p2hBefore, "破壊時2ドローが抑止された")

    // カウント4では転醒不可
    const sNoFlip = makeGame("u06-002-c4", false)
    sNoFlip.turnPlayer = "p2"
    sNoFlip.priorityPlayer = "p2"
    sNoFlip.players.p1.count = 4
    sNoFlip.players.p2.reserve = 10
    putOnField(sNoFlip, "p1", "BS55-002", 1)
    sNoFlip.players.p2.hand.push(OPP_DESTROY_M)
    act(sNoFlip, "p2", { type: "castMagic", handIndex: sNoFlip.players.p2.hand.length - 1 })
    assert(sNoFlip.players.p1.field.nexuses.length === 0 && sNoFlip.players.p1.field.spirits.length === 0, "カウント4では転醒不可")

    // 1-4: BS55-002_B Lv2 フラッシュで手札のドラグノを最大軽減召喚（Q8587 同名ターン1回・Lv1不可）
    const sFl = makeGame("u06-002-B-flash", false)
    sFl.phase = "attack"
    sFl.players.p1.reserve = 10
    sFl.players.p1.hand = [dragnoSp, dragnoSp]
    const b1 = putOnField(sFl, "p1", "BS55-002_B", 0) // Lv1
    const b2 = putOnField(sFl, "p1", "BS55-002_B", 1) // Lv2
    const atk = putOnField(sFl, "p1", RED_VANILLA, 1)
    act(sFl, "p1", { type: "attack", instanceId: atk.instanceId })
    if (sFl.priorityPlayer === "p2") act(sFl, "p2", { type: "pass" })
    assert(act(sFl, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "BS55-002_B-e2" }) !== null, "Lv1では起動不可")
    b1.cores = 1 // 2つともLv2に
    const resBefore = sFl.players.p1.reserve
    assert(act(sFl, "p1", { type: "activateAbility", instanceId: b2.instanceId, effectId: "BS55-002_B-e2" }) === null, "Lv2フラッシュでドラグノ召喚成功")
    assert(sFl.players.p1.field.spirits.some((x) => x.cardId === dragnoSp), "ドラグノが召喚された")
    assert(sFl.players.p1.reserve === resBefore - 2, `最大軽減1コスト+維持1コア=2消費 (got ${resBefore - sFl.players.p1.reserve})`)
    if (sFl.priorityPlayer === "p2") act(sFl, "p2", { type: "pass" })
    assert(act(sFl, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "BS55-002_B-e2" }) !== null, "Q8587: 2つ目の同名ネクサスでも同一ターン2回目は不可")
}

// ============================================================
// 2. BS55-019 黄泉ノ雷神ホノイカヅチ
// ============================================================
console.log("=== 2. BS55-019 ===")
{
    const izanagi = reg({
        cardId: "T2461-IZANAGI",
        name: "創界神イザナギ＆イザナミ",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["purple", "green"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })
    const jumaSp = reg({
        cardId: "T2461-JUMA",
        name: "仮樹魔スピリット",
        type: "spirit",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["樹魔"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const accelCard = reg({
        cardId: "T2461-ACCEL",
        name: "仮アクセル持ち",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2461-ACCEL-e1",
                kind: "handActivated",
                keyword: "accel",
                timing: "flash",
                cost: { pay: 2, reduction: [] },
                action: { type: "draw", count: 1 },
            },
        ],
    })
    const handImmuneNx = reg({
        cardId: "T2461-HAND-IMM",
        name: "仮手札保護ネクサス",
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
        effects: [{ id: "T2461-HAND-IMM-e1", kind: "globalConstraint", levels: [1], constraint: { type: "handImmuneForPid", includeNexus: true } }],
    })

    // 2-1: 召喚時2ドロー＋イザナギ＆イザナミありで相手フィールドコア2個リザーブ（創界石からは取れない）
    const s1 = makeGame("u06-019-1", false)
    s1.players.p1.reserve = 10
    putOnField(s1, "p1", izanagi, 2)
    const oppSp = putOnField(s1, "p2", RED_VANILLA, 3)
    const oppStone = putOnField(s1, "p2", RED_STONE, 2)
    s1.players.p1.hand.push("BS55-019")
    const hBefore = s1.players.p1.hand.length - 1
    assert(act(s1, "p1", { type: "summon", cores: 1, handIndex: s1.players.p1.hand.length - 1 }) === null, "BS55-019 召喚")
    assert(s1.players.p1.hand.length === hBefore + 2, "召喚時2ドロー")
    assert(oppSp.cores === 1, `相手スピリットから2個リザーブへ (got ${oppSp.cores})`)
    assert(oppStone.cores === 2, "相手の創界石からはコアを取れない")

    // イザナギ＆イザナミ不在ならコア除去なし
    const sNo = makeGame("u06-019-no", false)
    sNo.players.p1.reserve = 10
    const oppSp2 = putOnField(sNo, "p2", RED_VANILLA, 3)
    sNo.players.p1.hand.push("BS55-019")
    act(sNo, "p1", { type: "summon", cores: 1, handIndex: sNo.players.p1.hand.length - 1 })
    assert(oppSp2.cores === 3, "イザナギ＆イザナミ不在時はコア除去なし")

    // 2-2: Lv2自アタックステップ、霊獣/樹魔の体数ぶん相手手札コスト+1（重複不可・Q8613手札耐性・Q8614アクセル不変）
    const sCost = makeGame("u06-019-cost", false)
    sCost.phase = "attack"
    putOnField(sCost, "p1", "BS55-019", 3) // Lv2 (霊獣1)
    putOnField(sCost, "p1", "BS55-019", 3) // Lv2 (霊獣2、重複不可)
    putOnField(sCost, "p1", jumaSp, 1) // 樹魔3
    refreshLevelAsOverrides(sCost)
    assert(effectiveCost(sCost, "p2", getCard(accelCard)) === 8, `霊獣/樹魔3体で+3 (5→8, got ${effectiveCost(sCost, "p2", getCard(accelCard))})`)
    const accelEff = getCard(accelCard).effects[0] as Extract<CardData["effects"][number], { kind: "handActivated" }>
    assert("pay" in accelEff.cost && handAbilityEffectiveCost(sCost, "p2", accelEff.cost.pay, accelEff.cost.reduction, getCard(accelCard), "hand", "accel") === 2, "Q8614: アクセルのコストは増えない (2のまま)")
    // メインステップでは増えない
    sCost.phase = "main"
    assert(effectiveCost(sCost, "p2", getCard(accelCard)) === 5, "メインステップでは増えない")
    // Q8613: 相手手札耐性中は増えない
    sCost.phase = "attack"
    putOnField(sCost, "p2", handImmuneNx, 0)
    refreshLevelAsOverrides(sCost)
    assert(effectiveCost(sCost, "p2", getCard(accelCard)) === 5, "Q8613: 相手手札耐性中はコスト増加しない")
}

// ============================================================
// 3. BS55-040 / BS55-040_B 氷の家令ライサ / アイスパレス
// ============================================================
console.log("=== 3. BS55-040 / BS55-040_B ===")
{
    const voidBlockNx = reg({
        cardId: "T2461-VOID-BLOCK",
        name: "ボイド増加禁止ネクサス",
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
        effects: [{ id: "T2461-VOID-BLOCK-e1", kind: "globalConstraint", levels: [1], constraint: { type: "noVoidCoreGainByEffect", side: "both" } }],
    })
    const iceSp = reg({
        cardId: "T2461-ICE-SP",
        name: "仮氷姫スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })

    // 3-1: 召喚時ボイドからコア+1（禁止下では置かれない）
    const s1 = makeGame("u06-040-1", false)
    s1.players.p1.reserve = 10
    s1.players.p1.hand.push("BS55-040")
    assert(act(s1, "p1", { type: "summon", cores: 1, handIndex: s1.players.p1.hand.length - 1 }) === null, "BS55-040 召喚")
    const raisa = s1.players.p1.field.spirits.find((x) => x.cardId === "BS55-040")!
    assert(raisa.cores === 2, `維持1+召喚時1=2 (got ${raisa.cores})`)

    const sBlk = makeGame("u06-040-1b", false)
    sBlk.players.p1.reserve = 10
    putOnField(sBlk, "p2", voidBlockNx, 0)
    sBlk.players.p1.hand.push("BS55-040")
    act(sBlk, "p1", { type: "summon", cores: 1, handIndex: sBlk.players.p1.hand.length - 1 })
    assert(sBlk.players.p1.field.spirits.find((x) => x.cardId === "BS55-040")!.cores === 1, "ボイド増加禁止下ではコアは増えない")

    // 3-2: Lv2自分メインステップ中、氷姫スピリットすべて＋白創界石すべてに白シンボル+1
    const sSym = makeGame("u06-040-sym", false)
    sSym.phase = "main"
    const r = putOnField(sSym, "p1", "BS55-040", 3) // Lv2 (氷姫、白1→2)
    putOnField(sSym, "p1", iceSp, 1) // 氷姫 (白1→2)
    putOnField(sSym, "p1", WHITE_STONE, 0) // 白創界石 (白1→2)
    putOnField(sSym, "p1", RED_STONE, 0) // 赤創界石 (白0のまま)
    refreshLevelAsOverrides(sSym)
    assert(countSymbols(sSym.players.p1, ["white"]) === 6, `氷姫2体+白創界石1つで白シンボル3→6 (got ${countSymbols(sSym.players.p1, ["white"])})`)
    sSym.phase = "attack"
    refreshLevelAsOverrides(sSym)
    assert(countSymbols(sSym.players.p1, ["white"]) === 3, "アタックステップでは増えない")
    sSym.phase = "main"
    r.cores = 1 // Lv1
    refreshLevelAsOverrides(sSym)
    assert(countSymbols(sSym.players.p1, ["white"]) === 3, "Lv1では増えない")

    // 3-3: 転醒 → BS55-040_B 転醒時相手2体手札戻し → Lv2相手エンドステップ2枚オープン氷姫1枚回収＆残り破棄
    const sFlip = makeGame("u06-040-flip", true)
    sFlip.turnPlayer = "p2"
    sFlip.priorityPlayer = "p2"
    sFlip.players.p2.reserve = 10
    const rF = putOnField(sFlip, "p1", "BS55-040", 1)
    const o1 = putOnField(sFlip, "p2", RED_VANILLA, 1)
    const o2 = putOnField(sFlip, "p2", RED_VANILLA, 1)
    sFlip.players.p2.hand.push(OPP_DESTROY_M)
    act(sFlip, "p2", { type: "castMagic", handIndex: sFlip.players.p2.hand.length - 1 })
    if (sFlip.pendingChoice?.kind === "target" && sFlip.pendingChoice.pid === "p2") pickTargets(sFlip, "p2", [rF.instanceId])
    pickOption(sFlip, "p1", "転醒")
    assert(rF.cardId === "BS55-040_B" && sFlip.players.p1.count === 1, "BS55-040_B に裏返りカウント+1")
    if (sFlip.pendingChoice?.kind === "target") pickTargets(sFlip, "p1", [o1.instanceId])
    if (sFlip.pendingChoice?.kind === "target") pickTargets(sFlip, "p1", [o2.instanceId])
    assert(sFlip.players.p2.field.spirits.length === 0, "転醒時で相手2体を手札に戻した")

    // 相手エンドステップ Lv2 で2枚オープン（氷姫1枚手札・残りトラッシュ）
    sFlip.players.p1.deck = [iceSp, RED_VANILLA, RED_VANILLA]
    const hBeforeEnd = sFlip.players.p1.hand.length
    const trBeforeEnd = sFlip.players.p1.trashCards.length
    act(sFlip, "p2", { type: "endTurn" })
    if (sFlip.pendingChoice?.kind === "option") pickOption(sFlip, "p1", "発動")
    if (sFlip.pendingChoice?.kind === "option") pickOption(sFlip, "p1", "仮氷姫")
    assert(sFlip.players.p1.hand.length === hBeforeEnd + 2 && sFlip.players.p1.hand.includes(iceSp), `相手エンドステップで氷姫1枚手札回収 (+自ドローステップ1枚, got ${sFlip.players.p1.hand.length - hBeforeEnd}, hasIce=${sFlip.players.p1.hand.includes(iceSp)})`)
    assert(sFlip.players.p1.trashCards.length === trBeforeEnd + 1, "残り1枚を破棄")
}

// ============================================================
// 4. BS55-045 氷奏の乙女エリザヴェータ
// ============================================================
console.log("=== 4. BS55-045 ===")
{
    const nxLeaveDraw = reg({
        cardId: "T2461-NX-LEAVE",
        name: "離脱時ドローネクサス",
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
        effects: [{ id: "T2461-NX-LEAVE-e1", kind: "triggered", trigger: "onLeaveField", levels: [1], optional: false, action: { type: "draw", count: 2 } }],
    })
    const gwNonKigen = reg({
        cardId: "T2461-GW-PLAIN",
        name: "起幻なし創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })
    const gwKigen = reg({
        cardId: "T2461-GW-KIGEN",
        name: "起幻持ち創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })

    // 4-1: 召喚時モード①：カウント2以上で相手通常ネクサスを効果発揮させずデッキ下戻し
    const s1 = makeGame("u06-045-1a", true)
    s1.players.p1.reserve = 10
    s1.players.p1.count = 2
    putOnField(s1, "p2", nxLeaveDraw, 0)
    s1.players.p1.hand.push("BS55-045")
    const p2h1 = s1.players.p2.hand.length
    act(s1, "p1", { type: "summon", cores: 1, handIndex: s1.players.p1.hand.length - 1 })
    pickOption(s1, "p1", "デッキの下に戻す")
    assert(s1.players.p2.field.nexuses.length === 0, "相手通常ネクサスがデッキ下に戻った")
    assert(s1.players.p2.hand.length === p2h1, "カウント2以上で離脱時効果を抑止")

    // カウント1では離脱時効果は抑止されない
    const s1b = makeGame("u06-045-1b", true)
    s1b.players.p1.reserve = 10
    s1b.players.p1.count = 1
    putOnField(s1b, "p2", nxLeaveDraw, 0)
    s1b.players.p1.hand.push("BS55-045")
    const p2h1b = s1b.players.p2.hand.length
    act(s1b, "p1", { type: "summon", cores: 1, handIndex: s1b.players.p1.hand.length - 1 })
    pickOption(s1b, "p1", "デッキの下に戻す")
    assert(s1b.players.p2.hand.length === p2h1b + 2, `カウント1では離脱時2ドローが発揮 (got ${s1b.players.p2.hand.length - p2h1b}, pending=${JSON.stringify(s1b.pendingChoice?.kind)}, nxLeft=${s1b.players.p2.field.nexuses.length})`)

    // 4-2: 召喚時モード②：起幻なしの相手創界神破壊（起幻持ち創界神は対象外）
    const s2 = makeGame("u06-045-2", true)
    s2.players.p1.reserve = 10
    putOnField(s2, "p2", gwNonKigen, 2)
    putOnField(s2, "p2", gwKigen, 2)
    s2.players.p1.hand.push("BS55-045")
    act(s2, "p1", { type: "summon", cores: 1, handIndex: s2.players.p1.hand.length - 1 })
    pickOption(s2, "p1", "創界神ネクサス")
    assert(s2.players.p2.field.grandwalkers.length === 1 && s2.players.p2.field.grandwalkers[0]!.cardId === gwKigen, "起幻なし創界神のみ破壊・起幻持ち創界神は残存")

    // 4-3: スピリット/ネクサス効果耐性（マジックは受ける）
    const sImm = makeGame("u06-045-imm", false)
    sImm.turnPlayer = "p2"
    sImm.priorityPlayer = "p2"
    sImm.players.p2.reserve = 10
    putOnField(sImm, "p1", "BS55-045", 1)
    const oppDsp = putOnField(sImm, "p2", OPP_DESTROY_SP, 1)
    act(sImm, "p2", { type: "activateAbility", instanceId: oppDsp.instanceId, effectId: `${OPP_DESTROY_SP}-e1` })
    assert(sImm.players.p1.field.spirits.length === 1, "相手スピリット効果を受けない")
    sImm.players.p2.hand.push(OPP_DESTROY_M)
    act(sImm, "p2", { type: "castMagic", handIndex: sImm.players.p2.hand.length - 1 })
    assert(sImm.players.p1.field.spirits.length === 0, "相手マジック効果は受ける")

    // 4-4: Lv2自分アタックステップフラッシュでターン1回、氷姫回復→相手スピリット1体手札戻し
    const sAct = makeGame("u06-045-act", false)
    sAct.phase = "attack"
    const eli = putOnField(sAct, "p1", "BS55-045", 2) // Lv2
    const oSp = putOnField(sAct, "p2", RED_VANILLA, 1)
    act(sAct, "p1", { type: "attack", instanceId: eli.instanceId })
    if (sAct.priorityPlayer === "p2") act(sAct, "p2", { type: "pass" })
    assert(act(sAct, "p1", { type: "activateAbility", instanceId: eli.instanceId, effectId: "BS55-045-e3" }) === null, "氷姫回復＋相手手札戻し成功")
    assert(!eli.isRested, "エリザヴェータが回復した")
    assert(sAct.players.p2.field.spirits.every((x) => x.instanceId !== oSp.instanceId), "相手スピリットが手札に戻った")
    if (sAct.priorityPlayer === "p2") act(sAct, "p2", { type: "pass" })
    assert(act(sAct, "p1", { type: "activateAbility", instanceId: eli.instanceId, effectId: "BS55-045-e3" }) !== null, "ターン2回目は起動不可")
}

// ============================================================
// 5. BS55-047 魔導氷姫アガーフィア（BurstAlsoOnTrigger ownSpiritAttacked）
// ============================================================
console.log("=== 5. BS55-047 ===")
{
    const iceCost6 = reg({
        cardId: "T2461-ICE-C6",
        name: "コスト6氷姫アタック時ドロー",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2461-ICE-C6-e1", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
    })
    const iceCost5B = reg({
        cardId: "T2461-ICE-C5_B",
        name: "コスト7氷姫裏",
        type: "spirit",
        colors: ["white"],
        cost: 7,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["white"],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
        face: "back",
        frontFace: "T2461-ICE-C5",
        countOnFlip: 1,
    })
    const iceCost5 = reg({
        cardId: "T2461-ICE-C5",
        name: "コスト5氷姫転醒前",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
        face: "front",
        backFace: iceCost5B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
    })
    const iceSmall = reg({
        cardId: "T2461-ICE-SMALL",
        name: "小型氷姫",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const nonIceCost6 = reg({
        cardId: "T2461-NONICE-C6",
        name: "非氷姫コスト6",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const iceUltCost6 = reg({
        cardId: "T2461-ICE-ULT6",
        name: "氷姫コスト6アルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["氷姫"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })

    // 5-1: コスト6氷姫アタック→アタック時ドロー解決後にバースト解決（Q8661）→氷姫耐性＋3枚オープン1コスト召喚＆残り破棄＋自身無償召喚
    const s1 = makeGame("u06-047-1", true)
    s1.phase = "attack"
    s1.players.p1.reserve = 10
    s1.players.p1.burst = "BS55-047"
    s1.players.p1.deck = [RED_VANILLA, iceSmall, RED_VANILLA, RED_VANILLA] // 先頭はアタック時ドロー用、次3枚がオープン用
    const atk6 = putOnField(s1, "p1", iceCost6, 1)
    const handBefore = s1.players.p1.hand.length
    assert(act(s1, "p1", { type: "attack", instanceId: atk6.instanceId }) === null, "コスト6氷姫アタック")
    // Q8661: アタック時ドローが先に解決してからバースト発動確認が出る
    assert(s1.players.p1.hand.length === handBefore + 1, "Q8661: アタック時ドローがバーストより先に解決")
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.pid === "p1", "BS55-047 バースト発動確認待ち")
    pickOption(s1, "p1", "発動")
    for (let i = 0; i < 10 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.kind === "option") {
            const pick = pc.options!.find((o) => o.includes("小型氷姫") || o.includes("召喚")) ?? pc.options![0]!
            act(s1, pc.pid, { type: "resolveChoice", option: pick })
        } else if (pc.kind === "card") {
            act(s1, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else break
    }
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === iceSmall), "3枚オープンから氷姫を1コスト召喚")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === "BS55-047"), "アガーフィア自身がバースト召喚された")
    assert(s1.players.p1.trashCards.length === 2, `残り2枚が破棄された (got ${s1.players.p1.trashCards.length})`)
    // 付与された相手効果耐性が効いている（相手のフラッシュ破壊が効かない）
    const oppD = putOnField(s1, "p2", OPP_DESTROY_SP, 1)
    if (s1.priorityPlayer === "p1") act(s1, "p1", { type: "pass" })
    act(s1, "p2", { type: "activateAbility", instanceId: oppD.instanceId, effectId: `${OPP_DESTROY_SP}-e2` })
    assert(s1.players.p1.field.spirits.length === 3, "氷姫すべてが相手効果耐性で残存")

    // 5-2: Q8662 コスト5氷姫がアタック後に転醒してコスト7になっても発動しない
    const sQ8662 = makeGame("u06-047-q8662", false)
    sQ8662.phase = "attack"
    sQ8662.players.p1.burst = "BS55-047"
    const atk5 = putOnField(sQ8662, "p1", iceCost5, 1)
    act(sQ8662, "p1", { type: "attack", instanceId: atk5.instanceId })
    assert(atk5.cardId === iceCost5B, "コスト5氷姫がアタックでコスト7へ転醒した")
    assert(sQ8662.players.p1.burst === "BS55-047", "Q8662: アタック宣言時はコスト5だったのでバースト発動しない")

    // 5-3: 非氷姫コスト6・氷姫アルティメットでは発動しない
    const sNonIce = makeGame("u06-047-nonice", false)
    sNonIce.phase = "attack"
    sNonIce.players.p1.burst = "BS55-047"
    const ni = putOnField(sNonIce, "p1", nonIceCost6, 1)
    act(sNonIce, "p1", { type: "attack", instanceId: ni.instanceId })
    assert(sNonIce.players.p1.burst === "BS55-047", "非氷姫コスト6では発動しない")

    const sUlt = makeGame("u06-047-ult", false)
    sUlt.phase = "attack"
    sUlt.players.p1.burst = "BS55-047"
    const iu = putOnField(sUlt, "p1", iceUltCost6, 1)
    act(sUlt, "p1", { type: "attack", instanceId: iu.instanceId })
    assert(sUlt.players.p1.burst === "BS55-047", "氷姫アルティメットでは発動しない")
}

// ============================================================
// 6. BS55-049 果物人キウイーバードマン
// ============================================================
console.log("=== 6. BS55-049 ===")
{
    const blueNx3 = reg({
        cardId: "T2461-BLUE-NX3",
        name: "コスト3青ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2461-BLUE-NX3-e1", kind: "activated", levels: [1], timing: "main", action: { type: "draw", count: 1 } }],
    })
    const blueNx4 = reg({
        cardId: "T2461-BLUE-NX4",
        name: "コスト4青ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2461-BLUE-NX4-e1", kind: "activated", levels: [1], timing: "main", action: { type: "draw", count: 1 } }],
    })
    const oppDiscard3M = reg({
        cardId: "T2461-DISCARD3",
        name: "手札3枚破棄マジック",
        type: "magic",
        colors: ["purple"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "T2461-DISCARD3-e1", kind: "magic", timing: "main", action: { type: "discard", from: "hand", side: "opponent", count: 3 } }],
    })

    // 6-1: コスト3以下青ネクサス効果無効（コスト4青ネクサスは有効）
    const s1 = makeGame("u06-049-1", false)
    putOnField(s1, "p1", "BS55-049", 1)
    const bn3 = putOnField(s1, "p1", blueNx3, 0)
    const bn4 = putOnField(s1, "p1", blueNx4, 0)
    const h0 = s1.players.p1.hand.length
    assert(act(s1, "p1", { type: "activateAbility", instanceId: bn3.instanceId, effectId: `${blueNx3}-e1` }) !== null, "コスト3青ネクサスは起動不可")
    assert(act(s1, "p1", { type: "activateAbility", instanceId: bn4.instanceId, effectId: `${blueNx4}-e1` }) === null, "コスト4青ネクサスは起動可")
    assert(s1.players.p1.hand.length === h0 + 1, "コスト4青ネクサスのドロー成功")

    // 6-2: ソウルコアありでアタック不可＆相手効果完全耐性、外すと両方解除
    const sSc = makeGame("u06-049-sc", false)
    sSc.phase = "attack"
    const kiwi = putOnField(sSc, "p1", "BS55-049", 1)
    kiwi.soulCoreOn = true
    sSc.players.p1.soulCore = { zone: "instance", instanceId: kiwi.instanceId }
    assert(act(sSc, "p1", { type: "attack", instanceId: kiwi.instanceId }) !== null, "ソウルコアありでアタック不可")
    sSc.turnPlayer = "p2"
    sSc.priorityPlayer = "p2"
    sSc.phase = "main"
    sSc.players.p2.reserve = 10
    sSc.players.p2.hand.push(OPP_DESTROY_M)
    act(sSc, "p2", { type: "castMagic", handIndex: sSc.players.p2.hand.length - 1 })
    assert(sSc.players.p1.field.spirits.length === 1, "ソウルコアありで相手マジック破壊を受けない")
    delete kiwi.soulCoreOn
    sSc.players.p1.soulCore = { zone: "reserve" }
    sSc.players.p2.hand.push(OPP_DESTROY_M)
    act(sSc, "p2", { type: "castMagic", handIndex: sSc.players.p2.hand.length - 1 })
    assert(sSc.players.p1.field.spirits.length === 0, "ソウルコアを外すと相手マジックで破壊される")

    // 6-3: Lv2手札6枚以下で手札保護、手札7枚から3枚破棄は3枚とも破棄（Q8665）
    const sHand = makeGame("u06-049-hand", false)
    sHand.turnPlayer = "p2"
    sHand.priorityPlayer = "p2"
    sHand.players.p2.reserve = 10
    putOnField(sHand, "p1", "BS55-049", 2) // Lv2
    sHand.players.p1.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 6枚
    sHand.players.p2.hand.push(oppDiscard3M)
    act(sHand, "p2", { type: "castMagic", handIndex: sHand.players.p2.hand.length - 1 })
    assert(sHand.players.p1.hand.length === 6, "手札6枚以下なら相手の手札破棄を受けない")

    sHand.players.p1.hand.push(RED_VANILLA) // 7枚
    sHand.players.p2.hand.push(oppDiscard3M)
    act(sHand, "p2", { type: "castMagic", handIndex: sHand.players.p2.hand.length - 1 })
    assert(sHand.players.p1.hand.length === 4, `Q8665: 手札7枚から3枚同時破棄→4枚 (got ${sHand.players.p1.hand.length})`)
}

// ============================================================
// 7. BS55-054 堕天使リーディエ
// ============================================================
console.log("=== 7. BS55-054 ===")
{
    // 7-1: アタック時デッキ下1ドロー→ライフ1個自身へ置いて相手通常ネクサスをデッキ下へ（Q8675 自分バースト効果不発）
    const s1 = makeGame("u06-054-1", false)
    s1.phase = "attack"
    s1.players.p1.deck = [RED_VANILLA, RED_VANILLA, WHITE_STONE] // 底が WHITE_STONE
    s1.players.p1.burst = ALEX // Q8675: セット中耐性バースト
    const lied = putOnField(s1, "p1", "BS55-054", 1)
    putOnField(s1, "p2", NORMAL_RED_NX, 0)
    const lifeBefore = s1.players.p1.life
    assert(act(s1, "p1", { type: "attack", instanceId: lied.instanceId }) === null, "BS55-054 アタック")
    assert(s1.players.p1.hand.includes(WHITE_STONE), "デッキの下から1枚ドロー")
    assert(s1.players.p1.life === lifeBefore - 1 && lied.cores === 2, "ライフ1個を自身へ置いた")
    assert(s1.players.p2.field.nexuses.length === 0, "相手通常ネクサスをデッキ下へ戻した")
    assert(s1.players.p1.burst === null && s1.players.p1.trashCards.includes(ALEX), "Q8675: アレックスは発動したが効果発揮せずトラッシュへ")
    assert(s1.players.p1.field.spirits.every((x) => x.cardId !== ALEX), "Q8675: アレックスは召喚されない")

    // 相手通常ネクサス不在時はライフを置かない
    const sNoNx = makeGame("u06-054-nonx", false)
    sNoNx.phase = "attack"
    const lied2 = putOnField(sNoNx, "p1", "BS55-054", 1)
    const life2 = sNoNx.players.p1.life
    act(sNoNx, "p1", { type: "attack", instanceId: lied2.instanceId })
    assert(sNoNx.players.p1.life === life2, "相手通常ネクサス不在時はライフを置かない")

    // 7-2: Lv3アタック中は相手スピリット/アルティメット/ネクサス効果耐性（Lv2・マジックは受ける）
    const sLv3 = makeGame("u06-054-lv3", false)
    sLv3.phase = "attack"
    const lied3 = putOnField(sLv3, "p1", "BS55-054", 3) // Lv3
    const oppD = putOnField(sLv3, "p2", OPP_DESTROY_SP, 1)
    act(sLv3, "p1", { type: "attack", instanceId: lied3.instanceId })
    act(sLv3, "p2", { type: "activateAbility", instanceId: oppD.instanceId, effectId: `${OPP_DESTROY_SP}-e2` })
    assert(sLv3.players.p1.field.spirits.some((x) => x.instanceId === lied3.instanceId), "Lv3アタック中は相手スピリット効果を受けない")

    const sLv2 = makeGame("u06-054-lv2", false)
    sLv2.phase = "attack"
    const lied2b = putOnField(sLv2, "p1", "BS55-054", 2) // Lv2
    const oppD2 = putOnField(sLv2, "p2", OPP_DESTROY_SP, 1)
    act(sLv2, "p1", { type: "attack", instanceId: lied2b.instanceId })
    act(sLv2, "p2", { type: "activateAbility", instanceId: oppD2.instanceId, effectId: `${OPP_DESTROY_SP}-e2` })
    assert(sLv2.players.p1.field.spirits.length === 0, "Lv2では相手スピリット効果を受ける")
}

for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("part2461 OK")
