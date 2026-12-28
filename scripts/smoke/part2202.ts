// smoke パート2202（BS48-gw13：神話ブレイヴに触れるスピリット3枚 BS48-042/043/063 と BS48-085 ブラフマーの創造神殿・部品 WS-10/WS-11）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { LIFE_TOLL_OPT_PAY, LIFE_TOLL_OPT_SKIP } from "../../server/src/logic/lifeToll"
import { setCardLookup } from "../../shared/cardDb"
import { matchesPick } from "../../shared/rules/cardPick"
import { countSymbols } from "../../shared/rules/symbols"
import { isTenshin } from "../../shared/rules/tenshin"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { lifeTollSummonDenial } from "../../shared/rules/lifeToll"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const C042 = "BS48-042" // セブンシスターズ ターユゲテー（白・コスト5・Lv1:1/4000 Lv2:3/7000）
const C043 = "BS48-043" // 聖刻兵パラトルーパー・メエヘイト（白・コスト5・Lv1:1/4000 Lv2:2/6000）
const C063 = "BS48-063" // 三叉銃の神海賊ディアマンテ（青・コスト6・Lv1:1/5000 Lv2:2/7000 Lv3:4/10000）
const C085 = "BS48-085" // ブラフマーの創造神殿（赤・ネクサス・コスト3・Lv1:0 Lv2:1）

const SAGA_WHITE = "BS48-079" // 聖刻神銃ジェフト＝グリフ（白1色・神話ブレイヴ）
const SAGA_RED = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤1色・神話ブレイヴ）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・通常ブレイヴ）
const GW_BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（【転神：2】）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BURST_LIFE = "BS14-092" // 烈光閃刃（赤バースト・自分のライフ減少後）

// テスト用カード登録
const T_SAGA_BI = "ZTEST2202-SAGA-WR" // 白/赤 2色の神話ブレイヴ
const T_NORMAL_WHITE_BRAVE = "ZTEST2202-BRAVE-W" // 白1色の通常ブレイヴ
const T_COST4 = "ZTEST2202-SP-C4" // コスト4スピリット
const T_COST5 = "ZTEST2202-SP-C5" // コスト5スピリット
const T_COST6 = "ZTEST2202-SP-C6" // コスト6スピリット
const T_COST7 = "ZTEST2202-SP-C7" // コスト7スピリット
const T_BRAVE_C5 = "ZTEST2202-BR-C5" // コスト5通常ブレイヴ（合体先コスト無制限）
const T_SOKU_C5 = "ZTEST2202-SOKU-C5" // コスト5【神速】スピリット
const T_ULT_C5 = "ZTEST2202-ULT-C5" // コスト5アルティメット
const T_MILL_ALLY = "ZTEST2202-MILL-ALLY" // アタック時相手デッキ2枚破棄する別スピリット
const T_HAND_IMMUNE_NX = "ZTEST2202-HAND-IMMUNE" // 自分の手札は相手の効果を受けない（ネクサス含む）
const T_SUMMON_C5_SP = "ZTEST2202-SUMMON-SP" // フラッシュ：手札からコスト5スピリット1体を召喚（耐性なし）
const T_SUMMON_C5_ARMOR_RED = "ZTEST2202-SUMMON-RED-ARMOR" // 【超装甲：赤】＋フラッシュ：手札からコスト5スピリット1体を召喚
const T_SIMUL_TWO_MAGIC = "ZTEST2202-SIMUL-2" // フラッシュ：手札からコスト5スピリット2体を同時に召喚
const T_BURST_SELF_C5 = "ZTEST2202-BURST-SELF5" // コスト5バースト（ライフ減少後：自身召喚）
const T_BURST_SUMMON_HAND = "ZTEST2202-BURST-HAND" // バースト（ライフ減少後：手札のコスト5スピリットを召喚）

registerCard({
    cardId: T_SAGA_BI,
    name: "テスト白赤神話ブレイヴ",
    type: "brave",
    braveKind: "saga",
    colors: ["white", "red"],
    cost: 4,
    reduction: [],
    family: ["神話"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 4 },
    nexusBraveCondition: { side: "own" },
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_NORMAL_WHITE_BRAVE,
    name: "テスト白通常ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["武装"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 4 },
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

for (const [id, name, cost, bp] of [
    [T_COST4, "テストコスト4", 4, 4000],
    [T_COST5, "テストコスト5", 5, 5000],
    [T_COST6, "テストコスト6", 6, 6000],
    [T_COST7, "テストコスト7", 7, 7000],
] as const) {
    registerCard({
        cardId: id,
        name,
        type: "spirit",
        colors: ["red"],
        cost,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

registerCard({
    cardId: T_BRAVE_C5,
    name: "テストコスト5ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["星竜"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
    braveCondition: { minCost: 0 },
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_SOKU_C5,
    name: "テストコスト5神速",
    type: "spirit",
    colors: ["green"],
    cost: 5,
    reduction: [],
    family: ["剣獣"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【神速】",
    effects: [{ id: `${T_SOKU_C5}-e1`, kind: "keyword", keyword: "soku", levels: null }],
})

registerCard({
    cardId: T_ULT_C5,
    name: "テストコスト5アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_MILL_ALLY,
    name: "テスト別破棄スピリット",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["闘神"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_MILL_ALLY}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "discard", from: "deck", side: "opponent", count: 2 },
        },
    ],
})

registerCard({
    cardId: T_HAND_IMMUNE_NX,
    name: "テスト手札耐性ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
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
            id: `${T_HAND_IMMUNE_NX}-e1`,
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "handImmuneForPid", includeNexus: true },
        },
    ],
})

registerCard({
    cardId: T_SUMMON_C5_SP,
    name: "テスト召喚効果スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_SUMMON_C5_SP}-e1`,
            kind: "activated",
            timing: "flash",
            levels: [1],
            action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: ["spirit", "ultimate"] } },
        },
    ],
})

registerCard({
    cardId: T_SUMMON_C5_ARMOR_RED,
    name: "テスト超装甲赤召喚スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["武装"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_SUMMON_C5_ARMOR_RED}-e1`,
            kind: "keyword",
            keyword: "superArmor",
            levels: [1],
            colors: ["red"],
        },
        {
            id: `${T_SUMMON_C5_ARMOR_RED}-e2`,
            kind: "activated",
            timing: "flash",
            levels: [1],
            action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: ["spirit", "ultimate"] } },
        },
    ],
})

registerCard({
    cardId: T_SIMUL_TWO_MAGIC,
    name: "テスト同時2体召喚マジック",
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
    effects: [
        {
            id: `${T_SIMUL_TWO_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 2, pick: { cardType: "spirit" } },
        },
    ],
})

registerCard({
    cardId: T_BURST_SELF_C5,
    name: "テストコスト5バースト召喚",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_BURST_SELF_C5}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "summon", from: "burst", pay: "free" },
        },
    ],
})

registerCard({
    cardId: T_BURST_SUMMON_HAND,
    name: "テストバースト手札召喚",
    type: "magic",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${T_BURST_SUMMON_HAND}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } },
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C042).name === "セブンシスターズ ターユゲテー" && getCard(C042).type === "spirit", "C042 確認")
    assert(getCard(C043).name === "聖刻兵パラトルーパー・メエヘイト" && getCard(C043).type === "spirit", "C043 確認")
    assert(getCard(C063).name === "三叉銃の神海賊ディアマンテ" && getCard(C063).type === "spirit", "C063 確認")
    assert(getCard(C085).name === "ブラフマーの創造神殿" && getCard(C085).type === "nexus", "C085 確認")
    assert(getCard(SAGA_WHITE).name === "聖刻神銃ジェフト＝グリフ" && getCard(SAGA_WHITE).braveKind === "saga", "SAGA_WHITE 確認")
    assert(getCard(SAGA_RED).name === "聖蓮神剣リグ・ヴェーダ" && getCard(SAGA_RED).braveKind === "saga", "SAGA_RED 確認")
    assert(getCard(GW_BRAHMA).name === "創造の創界神ブラフマー", "GW_BRAHMA 確認")
}

function fresh(turn: PlayerId = "p1", phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame("part2202", { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.turnPlayer = turn
    s.phase = phase
    s.turn = 3
    s.interactiveTargets = interactive
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].field.grandwalkers = []
        s.players[pid].field.combinedBraves = []
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].reserve = 15
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].deck = Array.from({ length: 20 }, () => VAN)
    }
    return s
}

function putSp(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNx(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, cores = 3) {
    const host = createInstance(hostCardId, s.turn, cores)
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.spirits.push(host)
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}: 失敗 (${err})`)
}

console.log("=== 1. BS48-042 セブンシスターズ ターユゲテー ===")
{
    // 1a. 召喚時（042-e1）：ボイドからコア+1、その後手札の神話ブレイヴを1コストで召喚
    const s = fresh("p1", "main", false)
    s.players.p1.hand.push(C042, SAGA_WHITE)
    const reserveBefore = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0 }, "042-e1 召喚")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C042)
    assert(sp !== undefined, "042-e1: ターユゲテーが召喚された")
    const hasSaga =
        s.players.p1.field.combinedBraves.some((b) => b.cardId === SAGA_WHITE) ||
        s.players.p1.field.spirits.some((b) => b.cardId === SAGA_WHITE)
    assert(hasSaga, "042-e1: 手札の神話ブレイヴを召喚した")
    assert(!s.players.p1.hand.includes(SAGA_WHITE), "042-e1: 神話ブレイヴが手札から減った")
    // ターユゲテー召喚5コスト + 維持1 + 神話ブレイヴ1コスト（ダイレクト合体なら維持0、スピリット状態なら維持1）。ボイドから+1されているので合計コアが増えている
    assert(s.players.p1.reserve <= reserveBefore - 5 - 1 - 1, `042-e1: 1コスト支払われている（reserve=${s.players.p1.reserve}）`)

    // 1b. 召喚時（042-e1 動かない・任意辞退）：通常ブレイヴのみでもボイドからコア+1は置かれ、通常ブレイヴは召喚されない
    const s2 = fresh("p1", "main", false)
    s2.players.p1.hand.push(C042, NORMAL_BRAVE)
    act(s2, "p1", { type: "summon", handIndex: 0 }, "042-e1 通常ブレイヴのみ")
    const sp2 = s2.players.p1.field.spirits.find((x) => x.cardId === C042)
    assert(sp2 !== undefined && sp2.cores === 2, `042-e1: 神話ブレイヴなしでもボイドからコア+1（cores=${sp2?.cores}）`)
    assert(s2.players.p1.hand.includes(NORMAL_BRAVE), "042-e1: 通常ブレイヴは召喚されない")

    // 1c. 召喚時（042-e1 対話ありで召喚辞退してもコア+1は置かれる）
    const s3 = fresh("p1", "main", true)
    s3.players.p1.hand.push(C042, SAGA_WHITE)
    act(s3, "p1", { type: "summon", handIndex: 0 }, "042-e1 対話召喚")
    assert(s3.pendingChoice !== null, "042-e1: 対話ありで神話ブレイヴ召喚の選択待ち")
    const sp3 = s3.players.p1.field.spirits.find((x) => x.cardId === C042)
    assert(sp3 !== undefined && sp3.cores === 2, "042-e1: 召喚選択前にボイドからコア+1済み")
    act(s3, "p1", { type: "resolveChoice" }, "042-e1 召喚辞退")
    assert(s3.players.p1.hand.includes(SAGA_WHITE), "042-e1: 辞退したので神話ブレイヴは手札に残る")

    // 1d. 合体中Lv2アタック時（042-e2）：神話ブレイヴ合体中・相手手札5枚 → 相手が選んで2枚になる
    const s4 = fresh("p1", "attack", true)
    const { host: h4 } = putCombined(s4, "p1", C042, SAGA_RED, 3) // Lv2
    s4.players.p2.hand.push(VAN, VAN, VAN, VAN, VAN)
    act(s4, "p1", { type: "attack", instanceId: h4.instanceId }, "042-e2 アタック")
    assert(s4.pendingChoice !== null && s4.pendingChoice.pid === "p2", "042-e2: 破棄するカードは相手(p2)が選ぶ")
    for (let i = 0; i < 3; i++) {
        if (s4.pendingChoice === null) break
        act(s4, "p2", { type: "resolveChoice", cardIndex: 0 }, `042-e2 相手破棄${i + 1}`)
    }
    assert(s4.players.p2.hand.length === 2, `042-e2: 相手手札が5枚→2枚になった（実値=${s4.players.p2.hand.length}）`)

    // 1e. 合体中Lv2ブロック時（042-e3）：神話ブレイヴ合体中・相手手札5枚 → 2枚になる
    const s5 = fresh("p2", "attack", false)
    const atk5 = putSp(s5, "p2", VAN, 1)
    const { host: blk5 } = putCombined(s5, "p1", C042, SAGA_RED, 3) // Lv2
    s5.players.p2.hand.push(VAN, VAN, VAN, VAN, VAN)
    act(s5, "p2", { type: "attack", instanceId: atk5.instanceId }, "042-e3 相手アタック")
    act(s5, "p1", { type: "pass" }, "042-e3 フラッシュ1パスp1")
    act(s5, "p2", { type: "pass" }, "042-e3 フラッシュ1パスp2")
    act(s5, "p1", { type: "block", instanceId: blk5.instanceId }, "042-e3 ブロック")
    assert(s5.players.p2.hand.length === 2, `042-e3: ブロック時で相手手札が5枚→2枚になった（実値=${s5.players.p2.hand.length}）`)

    // 1f. 042-e2 動かない：相手手札4枚では何も起きない／通常ブレイヴ合体中では5枚でも何も起きない
    const s6 = fresh("p1", "attack", false)
    const { host: h6 } = putCombined(s6, "p1", C042, SAGA_RED, 3)
    s6.players.p2.hand.push(VAN, VAN, VAN, VAN)
    act(s6, "p1", { type: "attack", instanceId: h6.instanceId }, "042-e2 手札4枚")
    assert(s6.players.p2.hand.length === 4, "042-e2: 相手手札4枚では破棄されない")

    const s7 = fresh("p1", "attack", false)
    const { host: h7 } = putCombined(s7, "p1", C042, NORMAL_BRAVE, 3)
    s7.players.p2.hand.push(VAN, VAN, VAN, VAN, VAN)
    act(s7, "p1", { type: "attack", instanceId: h7.instanceId }, "042-e2 通常ブレイヴ合体中")
    assert(s7.players.p2.hand.length === 5, "042-e2: 通常ブレイヴ合体中では破棄されない")
}

console.log("=== 2. BS48-043 聖刻兵パラトルーパー・メエヘイト ===")
{
    // 2a. 043-e1 動く：自分の白1色の神話ブレイヴ召喚時、手札から1コスト支払って召喚できる
    const s = fresh("p1", "main", false)
    s.players.p1.hand.push(SAGA_WHITE, C043)
    act(s, "p1", { type: "summon", handIndex: 0 }, "043-e1 白1色神話ブレイヴ召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C043), "043-e1: 白1色神話ブレイヴ召喚時に手札から召喚された")

    // 2b. 043-e1 動かない：白を含む2色の神話ブレイヴでは召喚できない
    const sBi = fresh("p1", "main", false)
    sBi.players.p1.hand.push(T_SAGA_BI, C043)
    act(sBi, "p1", { type: "summon", handIndex: 0 }, "043-e1 白赤2色神話ブレイヴ召喚")
    assert(!sBi.players.p1.field.spirits.some((x) => x.cardId === C043), "043-e1: 白を含む2色の神話ブレイヴでは召喚できない")

    // 2c. 043-e1 動かない：白1色の通常ブレイヴでは召喚できない
    const sNorm = fresh("p1", "main", false)
    sNorm.players.p1.hand.push(T_NORMAL_WHITE_BRAVE, C043)
    act(sNorm, "p1", { type: "summon", handIndex: 0 }, "043-e1 白通常ブレイヴ召喚")
    assert(!sNorm.players.p1.field.spirits.some((x) => x.cardId === C043), "043-e1: 白通常ブレイヴでは召喚できない")

    // 2d. 043-e1 動かない：相手の白1色神話ブレイヴ召喚では召喚できない
    const sOpp = fresh("p2", "main", false)
    sOpp.players.p2.hand.push(SAGA_WHITE)
    sOpp.players.p1.hand.push(C043)
    act(sOpp, "p2", { type: "summon", handIndex: 0 }, "043-e1 相手が白1色神話ブレイヴ召喚")
    assert(!sOpp.players.p1.field.spirits.some((x) => x.cardId === C043), "043-e1: 相手の白1色神話ブレイヴ召喚では召喚できない")

    // 2e. 043-e2a【重装甲：緑/白/青】はいつも・043-e2b アルティメット耐性は神話ブレイヴ合体中だけ
    const sRes = fresh("p1", "main", false)
    const solo = putSp(sRes, "p1", C043, 1)
    assert(
        boardResistanceAgainst(sRes, "p1", solo, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["green"] }) !== null,
        "043-e2a: 非合体時でも【重装甲：緑】で守られる",
    )
    assert(
        boardResistanceAgainst(sRes, "p1", solo, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["red"] }) === null,
        "043-e2b: 非合体時は相手アルティメットの効果を受ける",
    )

    const sNormRes = fresh("p1", "main", false)
    const { host: normHost } = putCombined(sNormRes, "p1", C043, NORMAL_BRAVE, 1)
    assert(
        boardResistanceAgainst(sNormRes, "p1", normHost, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["red"] }) === null,
        "043-e2b: 通常ブレイヴ合体中は相手アルティメットの効果を受ける",
    )

    const sSagaRes = fresh("p1", "main", false)
    const { host: sagaHost } = putCombined(sSagaRes, "p1", C043, SAGA_RED, 1)
    assert(
        boardResistanceAgainst(sSagaRes, "p1", sagaHost, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["red"] }) !== null,
        "043-e2b: 神話ブレイヴ合体中は相手アルティメットの効果を受けない",
    )

    // 2f. 043-e3 Lv2ブロック時 BP+5000（Lv1では不発）
    const sBlk = fresh("p2", "attack", false)
    const atk = putSp(sBlk, "p2", VAN, 1)
    const blkLv2 = putSp(sBlk, "p1", C043, 2) // Lv2: BP6000
    act(sBlk, "p2", { type: "attack", instanceId: atk.instanceId }, "043-e3 相手アタック")
    act(sBlk, "p1", { type: "pass" }, "043-e3 p1パス")
    act(sBlk, "p2", { type: "pass" }, "043-e3 p2パス")
    act(sBlk, "p1", { type: "block", instanceId: blkLv2.instanceId }, "043-e3 Lv2ブロック")
    assert(effectiveBp(sBlk, "p1", blkLv2) === 11000, `043-e3: Lv2ブロック時BP+5000（実値=${effectiveBp(sBlk, "p1", blkLv2)}）`)

    const sBlk1 = fresh("p2", "attack", false)
    const atk1 = putSp(sBlk1, "p2", VAN, 1)
    const blkLv1 = putSp(sBlk1, "p1", C043, 1) // Lv1: BP4000
    act(sBlk1, "p2", { type: "attack", instanceId: atk1.instanceId }, "043-e3 Lv1相手アタック")
    act(sBlk1, "p1", { type: "pass" }, "043-e3 Lv1 p1パス")
    act(sBlk1, "p2", { type: "pass" }, "043-e3 Lv1 p2パス")
    act(sBlk1, "p1", { type: "block", instanceId: blkLv1.instanceId }, "043-e3 Lv1ブロック")
    assert(effectiveBp(sBlk1, "p1", blkLv1) === 4000, `043-e3: Lv1ブロック時はBP+5000されない（実値=${effectiveBp(sBlk1, "p1", blkLv1)}）`)
}

console.log("=== 3. BS48-063 三叉銃の神海賊ディアマンテ ===")
{
    // 3a. 063-e1 動く：神話ブレイヴ無償召喚→そうしたときブレイヴのコストを無視してコスト6以下破壊（6+5=11でも破壊可）
    const s = fresh("p1", "main", false)
    s.players.p1.hand.push(C063, SAGA_RED)
    putCombined(s, "p2", T_COST6, T_BRAVE_C5, 1) // 元コスト6 + ブレイヴコスト5 = 合計11
    act(s, "p1", { type: "summon", handIndex: 0 }, "063-e1 召喚")
    assert(!s.players.p1.hand.includes(SAGA_RED), "063-e1: 神話ブレイヴを無償召喚した")
    assert(
        s.players.p2.trashCards.includes(T_COST6) && !s.players.p2.field.spirits.some((x) => x.cardId === T_COST6),
        "063-e1: ブレイヴのコストを無視して元コスト6の合体スピリットを破壊した",
    )

    // 3b. 063-e1 破壊対象がいない（コスト7のみ）でも神話ブレイヴは召喚できる（コスト7は破壊されない）
    const sNoTarget = fresh("p1", "main", false)
    sNoTarget.players.p1.hand.push(C063, SAGA_RED)
    putSp(sNoTarget, "p2", T_COST7, 1)
    act(sNoTarget, "p1", { type: "summon", handIndex: 0 }, "063-e1 破壊対象なしでも召喚")
    assert(!sNoTarget.players.p1.hand.includes(SAGA_RED), "063-e1: 破壊する相手がいなくても神話ブレイヴは召喚できる")
    assert(sNoTarget.players.p2.field.spirits.length === 1, "063-e1: 元コスト7は破壊されない")

    // 3c. 063-e1 動かない：通常ブレイヴしか無ければ召喚も破壊もしない
    const sNorm = fresh("p1", "main", false)
    sNorm.players.p1.hand.push(C063, NORMAL_BRAVE)
    putSp(sNorm, "p2", T_COST6, 1)
    act(sNorm, "p1", { type: "summon", handIndex: 0 }, "063-e1 通常ブレイヴのみ")
    assert(sNorm.players.p1.hand.includes(NORMAL_BRAVE), "063-e1: 通常ブレイヴは召喚されない")
    assert(sNorm.players.p2.field.spirits.length === 1, "063-e1: 召喚していないので破壊しない")

    // 3d. 063-e2 動く（非合体・通常ブレイヴ合体中）：Lv2アタック時5枚破棄＋シンボル0
    const s5 = fresh("p1", "attack", false)
    const { host: h5 } = putCombined(s5, "p1", C063, NORMAL_BRAVE, 2) // Lv2・通常ブレイヴ合体中
    const deckBefore5 = s5.players.p2.deck.length
    act(s5, "p1", { type: "attack", instanceId: h5.instanceId }, "063-e2 通常ブレイヴ合体中アタック")
    assert(deckBefore5 - s5.players.p2.deck.length === 5, `063-e2: 通常ブレイヴ合体中は5枚破棄（実値=${deckBefore5 - s5.players.p2.deck.length}）`)
    assert(countSymbols(s5.players.p1, ["blue", "red"]) === 0, "063-e2: バトル中シンボルが0になった")

    // 3e. 063-e2 動く（神話ブレイヴ合体中）：Lv2アタック時8枚破棄＋シンボル0
    const s8 = fresh("p1", "attack", false)
    const { host: h8 } = putCombined(s8, "p1", C063, SAGA_RED, 2) // Lv2・神話ブレイヴ合体中
    const deckBefore8 = s8.players.p2.deck.length
    act(s8, "p1", { type: "attack", instanceId: h8.instanceId }, "063-e2 神話ブレイヴ合体中アタック")
    assert(deckBefore8 - s8.players.p2.deck.length === 8, `063-e2: 神話ブレイヴ合体中は8枚破棄（実値=${deckBefore8 - s8.players.p2.deck.length}）`)
    assert(countSymbols(s8.players.p1, ["blue", "red"]) === 0, "063-e2: 神話ブレイヴ合体中でもシンボル0になる")

    // 3f. 063-e2 +3枚はこのスピリットの効果だけ（ほかの自分のカードの破棄には足さない）
    const sOther = fresh("p1", "attack", false)
    putCombined(sOther, "p1", C063, SAGA_RED, 2) // 場に神話ブレイヴ合体中ディアマンテ
    const ally = putSp(sOther, "p1", T_MILL_ALLY, 1) // 2枚破棄スピリット
    const deckBeforeO = sOther.players.p2.deck.length
    act(sOther, "p1", { type: "attack", instanceId: ally.instanceId }, "063-e2 他カードのアタック時破棄")
    assert(deckBeforeO - sOther.players.p2.deck.length === 2, `063-e2: 他の自分のカードには+3枚されない（実値=${deckBeforeO - sOther.players.p2.deck.length}）`)

    // 3g. 063-e3 合体中の神話ブレイヴが持つアタック時の破棄（2枚）も、このスピリットの破棄効果なので+3枚される
    const MILL_SAGA = "ZTEST2202-MILL-SAGA"
    registerCard({
        ...getCard(SAGA_RED),
        cardId: MILL_SAGA,
        effects: [{ id: `${MILL_SAGA}-e1`, kind: "triggered", trigger: "onAttack", levels: null, whileCombined: true, optional: false, action: { type: "discard", from: "deck", side: "opponent", count: 2 } }],
    })
    const sB = fresh("p1", "attack", false)
    const { host: hB } = putCombined(sB, "p1", C063, MILL_SAGA, 2)
    const deckBeforeB = sB.players.p2.deck.length
    act(sB, "p1", { type: "attack", instanceId: hB.instanceId }, "063-e3 破棄効果を持つ神話ブレイヴと合体中アタック")
    assert(deckBeforeB - sB.players.p2.deck.length === 13, `063-e3: 5枚と2枚のそれぞれに+3枚（実値=${deckBeforeB - sB.players.p2.deck.length}）`)
}

console.log("=== 4. BS48-085 ブラフマーの創造神殿（WS-10・WS-11） ===")
{
    // 4a. 085-e1：場の外でも系統「天渡」を持つ
    const s = fresh("p1", "main", false)
    assert(matchesPick(C085, { family: "天渡" }, undefined, undefined, s, "p1"), "085-e1: 場の外でも系統「天渡」を持つ")

    // 4b. 085-e2（WS-10）：相手アタックステップに相手が効果でコスト5以上を召喚 → ライフ1個ボイド（バースト不発）
    const sEff = fresh("p2", "attack", false)
    putNx(sEff, "p1", C085, 0) // Lv1
    const atkEff = putSp(sEff, "p2", T_SUMMON_C5_SP, 1)
    sEff.players.p2.hand.push(T_COST5)
    placeBurst(sEff, "p2", BURST_LIFE)
    act(sEff, "p2", { type: "attack", instanceId: atkEff.instanceId }, "085-e2 相手アタック")
    act(sEff, "p1", { type: "pass" }, "085-e2 フラッシュp1パス")
    act(sEff, "p2", { type: "activateAbility", instanceId: atkEff.instanceId, effectId: `${T_SUMMON_C5_SP}-e1` }, "085-e2 相手効果召喚")
    assert(sEff.players.p2.field.spirits.some((x) => x.cardId === T_COST5), "085-e2: コスト5スピリットが召喚された")
    assert(sEff.players.p2.life === 4, `085-e2: 相手のライフが1個ボイドに置かれた（life=${sEff.players.p2.life}）`)
    assert(sEff.players.p2.burst === BURST_LIFE, "085-e2: この効果でライフが減ってもバーストは発動できない")

    // 4c. 085-e2（WS-10）：自分アタックステップに相手が【神速】でコスト5以上を召喚 → ライフ1個ボイド
    const sSoku = fresh("p1", "attack", false)
    putNx(sSoku, "p1", C085, 0)
    const atkSoku = putSp(sSoku, "p1", VAN, 1)
    sSoku.players.p2.hand.push(T_SOKU_C5)
    act(sSoku, "p1", { type: "attack", instanceId: atkSoku.instanceId }, "085-e2 自分アタック")
    act(sSoku, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }, "085-e2 相手神速召喚")
    assert(sSoku.players.p2.field.spirits.some((x) => x.cardId === T_SOKU_C5), "085-e2: 神速スピリットが召喚された")
    assert(sSoku.players.p2.life === 4, `085-e2: 相手神速召喚でライフ1個ボイド（life=${sSoku.players.p2.life}）`)

    // 4d. 085-e2（WS-10 Q22965）：同時に2体召喚してもライフは1個だけ（通常ライフ1でも2体召喚可）
    const sSimul = fresh("p2", "attack", false)
    putNx(sSimul, "p1", C085, 0)
    const atkSimul = putSp(sSimul, "p2", VAN, 1)
    sSimul.players.p2.life = 2
    sSimul.players.p2.soulCore = { zone: "life" } // 通常ライフ1個＋ソウルコア1個
    sSimul.players.p2.hand.push(T_SIMUL_TWO_MAGIC, T_COST5, T_COST6)
    act(sSimul, "p2", { type: "attack", instanceId: atkSimul.instanceId }, "085-e2 同時召喚アタック")
    act(sSimul, "p1", { type: "pass" }, "085-e2 同時召喚p1パス")
    act(sSimul, "p2", { type: "castMagic", handIndex: 0 }, "085-e2 同時2体召喚マジック")
    assert(
        sSimul.players.p2.field.spirits.some((x) => x.cardId === T_COST5) &&
            sSimul.players.p2.field.spirits.some((x) => x.cardId === T_COST6),
        "085-e2 Q22965: 通常ライフ1でも同時2体召喚できた",
    )
    assert(sSimul.players.p2.life === 1, `085-e2 Q22965: 同時2体召喚でもライフは1個だけ減る（life=${sSimul.players.p2.life}）`)

    // 4e. 085-e2（WS-10 Q22968）：対話ありでライフを置かず召喚しないことを選べる
    const sDecline = fresh("p2", "attack", true)
    putNx(sDecline, "p1", C085, 0)
    const atkDec = putSp(sDecline, "p2", T_SUMMON_C5_SP, 1)
    sDecline.players.p2.hand.push(T_COST5)
    act(sDecline, "p2", { type: "attack", instanceId: atkDec.instanceId }, "085-e2 辞退アタック")
    act(sDecline, "p1", { type: "pass" }, "085-e2 辞退p1パス")
    act(sDecline, "p2", { type: "activateAbility", instanceId: atkDec.instanceId, effectId: `${T_SUMMON_C5_SP}-e1` }, "085-e2 辞退効果召喚")
    assert(sDecline.pendingChoice !== null, "085-e2 Q22968: ライフ確認待ちが出る")
    act(sDecline, "p2", { type: "resolveChoice", option: LIFE_TOLL_OPT_SKIP }, "085-e2 Q22968 置かない選択")
    assert(sDecline.players.p2.life === 5 && sDecline.players.p2.hand.includes(T_COST5), "085-e2 Q22968: ライフを減らさず召喚しなかった")

    // 4f. 085-e2（WS-10 Q22966・Q22967）：免除は召喚するカードと効果発揮元の両方が耐性を持つときだけ
    // 手札耐性のみ → 免除されない
    const sHandOnly = fresh("p2", "attack", false)
    putNx(sHandOnly, "p1", C085, 0)
    putNx(sHandOnly, "p2", T_HAND_IMMUNE_NX, 0)
    const atkHO = putSp(sHandOnly, "p2", T_SUMMON_C5_SP, 1)
    sHandOnly.players.p2.hand.push(T_COST5)
    act(sHandOnly, "p2", { type: "attack", instanceId: atkHO.instanceId }, "Q22966 アタック")
    act(sHandOnly, "p1", { type: "pass" }, "Q22966 p1パス")
    act(sHandOnly, "p2", { type: "activateAbility", instanceId: atkHO.instanceId, effectId: `${T_SUMMON_C5_SP}-e1` }, "Q22966 効果召喚")
    assert(sHandOnly.players.p2.life === 4, `Q22966: 手札耐性だけでは免除されずライフ1個ボイド（life=${sHandOnly.players.p2.life}）`)

    // 発揮元耐性（超装甲赤）のみ → 免除されない
    const sSrcOnly = fresh("p2", "attack", false)
    putNx(sSrcOnly, "p1", C085, 0)
    const atkSO = putSp(sSrcOnly, "p2", T_SUMMON_C5_ARMOR_RED, 1)
    sSrcOnly.players.p2.hand.push(T_COST5)
    act(sSrcOnly, "p2", { type: "attack", instanceId: atkSO.instanceId }, "Q22967 アタック")
    act(sSrcOnly, "p1", { type: "pass" }, "Q22967 p1パス")
    act(sSrcOnly, "p2", { type: "activateAbility", instanceId: atkSO.instanceId, effectId: `${T_SUMMON_C5_ARMOR_RED}-e2` }, "Q22967 効果召喚")
    assert(sSrcOnly.players.p2.life === 4, `Q22967: 発揮元の耐性だけでは免除されずライフ1個ボイド（life=${sSrcOnly.players.p2.life}）`)

    // 手札耐性＋発揮元耐性の両方 → 免除される
    const sBoth = fresh("p2", "attack", false)
    putNx(sBoth, "p1", C085, 0)
    putNx(sBoth, "p2", T_HAND_IMMUNE_NX, 0)
    const atkBoth = putSp(sBoth, "p2", T_SUMMON_C5_ARMOR_RED, 1)
    sBoth.players.p2.hand.push(T_COST5)
    act(sBoth, "p2", { type: "attack", instanceId: atkBoth.instanceId }, "Q22966/67両方 アタック")
    act(sBoth, "p1", { type: "pass" }, "Q22966/67両方 p1パス")
    act(sBoth, "p2", { type: "activateAbility", instanceId: atkBoth.instanceId, effectId: `${T_SUMMON_C5_ARMOR_RED}-e2` }, "Q22966/67両方 効果召喚")
    assert(sBoth.players.p2.field.spirits.some((x) => x.cardId === T_COST5), "Q22966/67両方: 召喚された")
    assert(sBoth.players.p2.life === 5, `Q22966/67両方: 両方耐性ならライフは減らない（life=${sBoth.players.p2.life}）`)

    // 4g. 085-e2 動かない：メインステップ／自分の召喚／コスト4以下／バースト効果召喚（自身＆手札）
    const sMain = fresh("p2", "main", false)
    putNx(sMain, "p1", C085, 0)
    sMain.players.p2.hand.push(T_COST5)
    act(sMain, "p2", { type: "summon", handIndex: 0 }, "085-e2 メインステップ")
    assert(sMain.players.p2.life === 5, "085-e2: メインステップでは働かない")

    const sOwn = fresh("p1", "attack", false)
    putNx(sOwn, "p1", C085, 0)
    const atkOwn = putSp(sOwn, "p1", T_SUMMON_C5_SP, 1)
    sOwn.players.p1.hand.push(T_COST5)
    act(sOwn, "p1", { type: "attack", instanceId: atkOwn.instanceId }, "085-e2 自分のアタック")
    act(sOwn, "p2", { type: "pass" }, "085-e2 自分召喚p2パス")
    act(sOwn, "p1", { type: "activateAbility", instanceId: atkOwn.instanceId, effectId: `${T_SUMMON_C5_SP}-e1` }, "085-e2 自分の効果召喚")
    assert(sOwn.players.p1.life === 5, "085-e2: 自分の召喚には掛からない（side: opponent）")

    const sLowCost = fresh("p2", "attack", false)
    putNx(sLowCost, "p1", C085, 0)
    const atkLC = putSp(sLowCost, "p2", T_SUMMON_C5_SP, 1)
    sLowCost.players.p2.hand.push(T_COST4)
    act(sLowCost, "p2", { type: "attack", instanceId: atkLC.instanceId }, "085-e2 コスト4アタック")
    act(sLowCost, "p1", { type: "pass" }, "085-e2 コスト4 p1パス")
    act(sLowCost, "p2", { type: "activateAbility", instanceId: atkLC.instanceId, effectId: `${T_SUMMON_C5_SP}-e1` }, "085-e2 コスト4召喚")
    assert(sLowCost.players.p2.life === 5, "085-e2: コスト4以下には掛からない")

    // アルティメット（コスト5）にも掛かることを lifeTollSummonDenial で確認
    const sUlt = fresh("p2", "attack", false)
    putNx(sUlt, "p1", C085, 0)
    sUlt.players.p2.life = 1
    sUlt.players.p2.soulCore = { zone: "life" }
    assert(
        lifeTollSummonDenial(sUlt, "p2", T_ULT_C5, { from: "hand", cause: "effect" }) !== null,
        "085-e2: コスト5アルティメットにも掛かる",
    )

    // バースト自身の召喚は免除（excludeBurst: true）
    const sBurstSelf = fresh("p1", "attack", false)
    putNx(sBurstSelf, "p1", C085, 0)
    const atkBS = putSp(sBurstSelf, "p1", VAN, 1)
    placeBurst(sBurstSelf, "p2", T_BURST_SELF_C5)
    act(sBurstSelf, "p1", { type: "attack", instanceId: atkBS.instanceId }, "085-e2 バースト自身アタック")
    act(sBurstSelf, "p2", { type: "pass" }, "085-e2 バースト自身p2パス")
    act(sBurstSelf, "p1", { type: "pass" }, "085-e2 バースト自身p1パス")
    act(sBurstSelf, "p2", { type: "takeLife" }, "085-e2 バースト自身ライフ受け")
    assert(sBurstSelf.players.p2.field.spirits.some((x) => x.cardId === T_BURST_SELF_C5), "085-e2: バースト自身が召喚された")
    assert(sBurstSelf.players.p2.life === 4, `085-e2: バースト召喚では追加ライフ減少なし（life=${sBurstSelf.players.p2.life}）`)

    // バースト効果からの手札召喚も免除（excludeBurst: true + currentEffectSource.burst）
    const sBurstHand = fresh("p1", "attack", false)
    putNx(sBurstHand, "p1", C085, 0)
    const atkBH = putSp(sBurstHand, "p1", VAN, 1)
    sBurstHand.players.p2.hand.push(T_COST5)
    placeBurst(sBurstHand, "p2", T_BURST_SUMMON_HAND)
    act(sBurstHand, "p1", { type: "attack", instanceId: atkBH.instanceId }, "085-e2 バースト手札アタック")
    act(sBurstHand, "p2", { type: "pass" }, "085-e2 バースト手札p2パス")
    act(sBurstHand, "p1", { type: "pass" }, "085-e2 バースト手札p1パス")
    act(sBurstHand, "p2", { type: "takeLife" }, "085-e2 バースト手札ライフ受け")
    assert(sBurstHand.players.p2.field.spirits.some((x) => x.cardId === T_COST5), "085-e2: バースト効果で手札から召喚された")
    assert(sBurstHand.players.p2.life === 4, `085-e2: バースト効果での手札召喚でも追加ライフ減少なし（life=${sBurstHand.players.p2.life}）`)

    // 4h. 085-e3（WS-11）：Lv2自分アタックステップに自分が【転神】を発揮したとき1ドロー
    const sTen = fresh("p1", "attack", false)
    putNx(sTen, "p1", C085, 1) // Lv2
    const gw = putGw(sTen, "p1", GW_BRAHMA, 2)
    const atkT = putSp(sTen, "p1", VAN, 1)
    act(sTen, "p1", { type: "attack", instanceId: atkT.instanceId }, "085-e3 転神前アタック")
    act(sTen, "p2", { type: "pass" }, "085-e3 p2パス")
    const handBefore = sTen.players.p1.hand.length
    act(sTen, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X08-e2" }, "085-e3 転神発揮")
    assert(isTenshin(gw), "085-e3: ブラフマーが【転神】した")
    assert(sTen.players.p1.hand.length === handBefore + 1, `085-e3: 【転神】発揮で1ドロー（増分=${sTen.players.p1.hand.length - handBefore}）`)

    // 4i. 085-e3 動かない：Lv1ではドローしない／不発時はドローしない／相手の【転神】ではドローしない
    const sTenLv1 = fresh("p1", "attack", false)
    putNx(sTenLv1, "p1", C085, 0) // Lv1
    const gw1 = putGw(sTenLv1, "p1", GW_BRAHMA, 2)
    const atkT1 = putSp(sTenLv1, "p1", VAN, 1)
    act(sTenLv1, "p1", { type: "attack", instanceId: atkT1.instanceId }, "085-e3 Lv1アタック")
    act(sTenLv1, "p2", { type: "pass" }, "085-e3 Lv1 p2パス")
    const handBefore1 = sTenLv1.players.p1.hand.length
    act(sTenLv1, "p1", { type: "activateAbility", instanceId: gw1.instanceId, effectId: "BS48-X08-e2" }, "085-e3 Lv1転神")
    assert(sTenLv1.players.p1.hand.length === handBefore1, "085-e3: Lv1ではドローしない")

    const sTenOpp = fresh("p2", "attack", false)
    putNx(sTenOpp, "p1", C085, 1) // p1側Lv2
    const gwOpp = putGw(sTenOpp, "p2", GW_BRAHMA, 2)
    const atkTO = putSp(sTenOpp, "p2", VAN, 1)
    act(sTenOpp, "p2", { type: "attack", instanceId: atkTO.instanceId }, "085-e3 相手アタック")
    act(sTenOpp, "p1", { type: "pass" }, "085-e3 相手転神p1パス")
    const handBeforeO = sTenOpp.players.p1.hand.length
    act(sTenOpp, "p2", { type: "activateAbility", instanceId: gwOpp.instanceId, effectId: "BS48-X08-e2" }, "085-e3 相手転神")
    assert(sTenOpp.players.p1.hand.length === handBeforeO, "085-e3: 相手の【転神】ではドローしない")

    // 不発時（場にいない創界神への tenshin アクション）は ownTenshin を発火しない
    const sFizzle = fresh("p1", "attack", false)
    putNx(sFizzle, "p1", C085, 1)
    const ghostGw = createInstance(GW_BRAHMA, sFizzle.turn, 2)
    const handBeforeF = sFizzle.players.p1.hand.length
    resolveAction(sFizzle, "p1", ghostGw, { type: "tenshin", bp: 3000, until: "turn" })
    assert(sFizzle.players.p1.hand.length === handBeforeF, "085-e3: 【転神】不発時は ownTenshin を起こさない")
}

console.log("すべてのチェックに合格しました 🎉（part2202）")
