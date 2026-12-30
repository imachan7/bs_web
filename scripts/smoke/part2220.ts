// smoke パート2220（BS49-X08 創界神アレス・設計の段3「2枚で同時にアタックする」／Q22998〜Q23013・Q27668）
import {
    assert,
    createGame,
    createInstance,
    destroyNexus,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardDataSource } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { canCoAttackPair } from "../../shared/rules/coAttack"
import { isAttacking } from "../../shared/rules/battleSides"
import { effectiveCost } from "../../shared/cost"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { decideAiAction } from "../../server/src/ai"

setCardLookup(getCard)

const ARES = "BS49-X08" // 創界神アレス（緑・コスト2・創界神ネクサス）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・軽減緑3・殻人・シンボル1・BP3000/7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非殻人・BP1000）
const ARANAMI = "BS49-085" // 荒波霊刃アラナミ（ネクサス合体中：アタック時リザーブ1コアをトラッシュ）
const RED_VOICE = "BS49-RV013" // レッドボイス（フラッシュ：「ブロックされない」すべて破壊）
const RAKAN = "BS31-048" // 巨腕の機巧武者ラカン（Lv2：BP10000以下は可能なら指定アタック）
const LARK_DRIVE = "BS01-148" // ラークドライブ（フラッシュ：ただちにバトル終了）
const LIFE_BURST = "BS14-114" // 雷神轟招来（バースト：自分のライフ減少後）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（アラナミ合体先用）

// テスト専用カード（Q22998〜Q23010・Q27668・条件外確認用）
const T_KAKU_A = "TEST-P2220-KAKU-A" // 殻人・1シンボル・BP3000・アタック時1ドロー
const T_KAKU_B = "TEST-P2220-KAKU-B" // 殻人・2シンボル・BP4000・アタック時ボイドからリザーブ+1コア
const T_KAKU_3SYM = "TEST-P2220-KAKU-3SYM" // 殻人・3シンボル（条件外）
const T_KAKU_DIRECT = "TEST-P2220-KAKU-DIRECT" // 殻人・1シンボル・アタック時指定アタック
const T_KAKU_ON_DEALT = "TEST-P2220-KAKU-DEALT" // 殻人・1シンボル・BP3000・onLifeDealt で1ドロー
const T_KAKU_OPP_LOST = "TEST-P2220-KAKU-OPPLOST" // 殻人・1シンボル・BP3000・相手ライフ減少時 BP+5000＆1ドロー
const T_WATCHER_ATTACK = "TEST-P2220-WATCH-ATK" // ネクサス・殻人がアタックしたとき1ドロー（Q27668）
const T_SINGLE_ATK_DESTROY = "TEST-P2220-SNGL-DEST" // マジック・アタックしている相手スピリット1体破壊（Q23010）
const T_ALL_ATK_DESTROY = "TEST-P2220-ALL-DEST" // マジック・アタックしている相手スピリットすべて破壊（Q23010）
const T_BIG_BLOCKER = "TEST-P2220-BIG-BLK" // ブロッカー用 BP6000
const T_ADD_2SYM_MAGIC = "TEST-P2220-ADD-2SYM" // 自分のスピリット1体に緑シンボル2つ追加（Q23004確認用）
const T_KAKU_BUILD = "TEST-P2220-KAKU-BUILD" // 殻人・名前「ビルド」含む（CB04-055即時バースト確認用）
const T_KAKU_SHINOU = "TEST-P2220-KAKU-SHINOU" // 殻人＋神皇（SD46-005セット召喚確認用）
const T_KAKU_COST2 = "TEST-P2220-KAKU-C2" // 殻人・コスト2（BS49-060相手アタック召喚確認用）
const T_KAKU_BATTLE_START = "TEST-P2220-KAKU-BSTART" // 殻人・『このスピリットのバトル時』1ドロー（指定アタック2体目確認用）
const T_KAKU_CAN_DIRECT = "TEST-P2220-KAKU-CDIR" // 殻人・宣言時指定アタック可（canDirectAttack）
const T_KAKU_MULTI_BLK = "TEST-P2220-KAKU-MBLK" // 殻人・2体ブロック要求（pendingBlockerIds別先拒否確認用）

const TEST_IDS = [
    T_KAKU_A,
    T_KAKU_B,
    T_KAKU_3SYM,
    T_KAKU_DIRECT,
    T_KAKU_ON_DEALT,
    T_KAKU_OPP_LOST,
    T_WATCHER_ATTACK,
    T_SINGLE_ATK_DESTROY,
    T_ALL_ATK_DESTROY,
    T_BIG_BLOCKER,
    T_ADD_2SYM_MAGIC,
    T_KAKU_BUILD,
    T_KAKU_SHINOU,
    T_KAKU_COST2,
    T_KAKU_BATTLE_START,
    T_KAKU_CAN_DIRECT,
    T_KAKU_MULTI_BLK,
]

function registerTestCards(): void {
    const base = getCard(KAKUJIN)
    CARD_DB.set(T_KAKU_A, {
        ...base,
        cardId: T_KAKU_A,
        name: "テスト殻人A",
        cost: 3,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${T_KAKU_A}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    })
    CARD_DB.set(T_KAKU_B, {
        ...base,
        cardId: T_KAKU_B,
        name: "テスト殻人B",
        cost: 4,
        family: ["殻人"],
        symbol: ["green", "green"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [
            {
                id: `${T_KAKU_B}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    })
    CARD_DB.set(T_KAKU_3SYM, {
        ...base,
        cardId: T_KAKU_3SYM,
        name: "テスト殻人3シンボル",
        cost: 6,
        family: ["殻人"],
        symbol: ["green", "green", "green"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        effects: [],
    })
    CARD_DB.set(T_KAKU_DIRECT, {
        ...base,
        cardId: T_KAKU_DIRECT,
        name: "テスト殻人指定アタック",
        cost: 3,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [
            {
                id: `${T_KAKU_DIRECT}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "directAttack", constraint: { type: "canDirectAttack", targetFilter: "any" } },
            },
        ],
    })
    CARD_DB.set(T_KAKU_ON_DEALT, {
        ...base,
        cardId: T_KAKU_ON_DEALT,
        name: "テスト殻人ライフ減らし時",
        cost: 3,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${T_KAKU_ON_DEALT}-e1`,
                kind: "triggered",
                trigger: "onLifeDealt",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    })
    CARD_DB.set(T_KAKU_OPP_LOST, {
        ...base,
        cardId: T_KAKU_OPP_LOST,
        name: "テスト殻人相手ライフ減少反応",
        cost: 3,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${T_KAKU_OPP_LOST}-e1`,
                kind: "fieldEvent",
                event: "opponentLifeLost",
                levels: [1],
                action: {
                    type: "sequence",
                    actions: [
                        { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "bp", amount: 5000 }] },
                        { type: "draw", count: 1 },
                    ],
                },
            },
        ],
    })
    CARD_DB.set(T_WATCHER_ATTACK, {
        cardId: T_WATCHER_ATTACK,
        name: "テスト殻人アタック監視ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_WATCHER_ATTACK}-e1`,
                kind: "fieldEvent",
                event: "anySpiritAttacked",
                levels: [1],
                subjectSide: "own",
                subjectFilter: { family: "殻人" },
                action: { type: "draw", count: 1 },
            },
        ],
    })
    const magicBase: CardDataSource = {
        cardId: T_SINGLE_ATK_DESTROY,
        name: "テストアタック中1体破壊",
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
                id: `${T_SINGLE_ATK_DESTROY}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: { attackingOnly: true } },
            },
        ],
    }
    CARD_DB.set(T_SINGLE_ATK_DESTROY, magicBase)
    CARD_DB.set(T_ALL_ATK_DESTROY, {
        ...magicBase,
        cardId: T_ALL_ATK_DESTROY,
        name: "テストアタック中すべて破壊",
        effects: [
            {
                id: `${T_ALL_ATK_DESTROY}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, all: true, filter: { attackingOnly: true } },
            },
        ],
    })
    CARD_DB.set(T_ADD_2SYM_MAGIC, {
        ...magicBase,
        cardId: T_ADD_2SYM_MAGIC,
        name: "テスト緑シンボル+2",
        colors: ["green"],
        effects: [
            {
                id: `${T_ADD_2SYM_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: {
                    type: "timedEffect",
                    count: 1,
                    side: "own",
                    duration: "turn",
                    content: [{ type: "symbolAdd", color: "green", count: 2 }],
                },
            },
        ],
    })
    CARD_DB.set(T_BIG_BLOCKER, {
        ...getCard(VANILLA),
        cardId: T_BIG_BLOCKER,
        name: "テストBP6000ブロッカー",
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        effects: [],
    })
    CARD_DB.set(T_KAKU_BUILD, {
        ...base,
        cardId: T_KAKU_BUILD,
        name: "テスト殻人ビルド",
        cost: 4,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    CARD_DB.set(T_KAKU_SHINOU, {
        ...base,
        cardId: T_KAKU_SHINOU,
        name: "テスト殻人神皇",
        cost: 4,
        family: ["殻人", "神皇"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    CARD_DB.set(T_KAKU_COST2, {
        ...base,
        cardId: T_KAKU_COST2,
        name: "テスト殻人コスト2",
        cost: 2,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    CARD_DB.set(T_KAKU_BATTLE_START, {
        ...base,
        cardId: T_KAKU_BATTLE_START,
        name: "テスト殻人バトル時",
        cost: 4,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${T_KAKU_BATTLE_START}-e1`,
                kind: "triggered",
                trigger: "onBattleStart",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    })
    CARD_DB.set(T_KAKU_CAN_DIRECT, {
        ...base,
        cardId: T_KAKU_CAN_DIRECT,
        name: "テスト殻人指定可",
        cost: 4,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [
            {
                id: `${T_KAKU_CAN_DIRECT}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "canDirectAttack",
                    targetFilter: "any",
                },
            },
        ],
    })
    CARD_DB.set(T_KAKU_MULTI_BLK, {
        ...base,
        cardId: T_KAKU_MULTI_BLK,
        name: "テスト殻人2体ブロック",
        cost: 4,
        family: ["殻人"],
        symbol: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [
            {
                id: `${T_KAKU_MULTI_BLK}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "blockRequiresCount",
                    count: 2,
                },
            },
        ],
    })
}

registerTestCards()

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && !s.pendingChoice && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパスが成立すること: ${err}`)
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ARES).name === "創界神アレス" && getCard(ARES).nexusKind === "grandwalker", "ARESは創界神ネクサス")
    assert(getCard(KAKUJIN).name === "月甲モノケイロス" && getCard(KAKUJIN).family.includes("殻人"), "KAKUJINは殻人")
    assert(getCard(ARANAMI).name === "荒波霊刃アラナミ", "ARANAMIの確認")
    assert(getCard(RED_VOICE).name === "レッドボイス", "RED_VOICEの確認")
    assert(getCard(RAKAN).name === "巨腕の機巧武者ラカン", "RAKANの確認")
    assert(getCard(LARK_DRIVE).name === "ラークドライブ", "LARK_DRIVEの確認")
}

console.log("=== 1. BS49-X08 創界神アレス（神託・e1シンボル緑扱い・e2神技3） ===")
{
    // 配置時神託（デッキ上3枚にコスト3以上の殻人が2枚、コスト1非対象が1枚）
    const s = game("ares_oracle")
    s.phase = "main"
    s.players.p1.hand = [ARES]
    s.players.p1.deck = [VANILLA, KAKUJIN, T_KAKU_A, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err === null, `アレス配置が成功すること: ${err}`)
    const ares = s.players.p1.field.grandwalkers.find((n) => n.cardId === ARES)
    assert(ares !== undefined, "アレスが配置されていること")
    assert(ares!.cores === 2, `神託で対象2枚ぶんコア+2されること (cores=${ares!.cores})`)
    // e1: このネクサスのシンボルは緑としても扱う（コスト5・緑軽減3のKAKUJINが軽減1効いてコスト4になる）
    assert(effectiveCost(s, "p1", getCard(KAKUJIN)) === 4, `e1: アレスのシンボルが緑軽減1として働くこと (cost=${effectiveCost(s, "p1", getCard(KAKUJIN))})`)

    // 【神技：3】相手疲労スピリットを手札に戻す
    const s2 = game("ares_skill_ok")
    const ares2 = putNexus(s2, "p1", ARES, 4)
    const oppRested = putSpirit(s2, "p2", VANILLA, 1, true)
    const oppFresh = putSpirit(s2, "p2", VANILLA, 1, false)
    const atk = putSpirit(s2, "p1", KAKUJIN, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック開始")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const skErr = handleAction(s2, "p1", { type: "activateAbility", instanceId: ares2.instanceId, effectId: "BS49-X08-e2" })
    assert(skErr === null, `【神技：3】が成功すること: ${skErr}`)
    assert(ares2.cores === 1, `アレスのコアが3減って1になること (cores=${ares2.cores})`)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "疲労スピリットが手札に戻ること")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "回復スピリットは残ること")
    assert(s2.players.p2.hand.includes(VANILLA), "相手の手札にカードが戻っていること")

    // 【神技：3】コア2個では使えないこと
    const s3 = game("ares_skill_low_cores")
    const ares3 = putNexus(s3, "p1", ARES, 2)
    putSpirit(s3, "p2", VANILLA, 1, true)
    const atk3 = putSpirit(s3, "p1", KAKUJIN, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "アタック開始(3)")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "相手フラッシュパス(3)")
    const skLow = handleAction(s3, "p1", { type: "activateAbility", instanceId: ares3.instanceId, effectId: "BS49-X08-e2" })
    assert(skLow !== null, "コア2個では【神技：3】を使えないこと")
}

console.log("=== 2. 条件に合わない2枚では同時アタック宣言できない ===")
{
    // 2a. 系統が違う
    const s1 = game("invalid_family")
    putNexus(s1, "p1", ARES, 1)
    const a1 = putSpirit(s1, "p1", KAKUJIN, 1)
    const b1 = putSpirit(s1, "p1", VANILLA, 1)
    assert(canCoAttackPair(s1, "p1", a1, b1) !== null, "系統違いは共有判定で不可")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: a1.instanceId, coAttackerInstanceIds: [b1.instanceId] }) !== null, "系統違いはサーバー拒否")

    // 2b. シンボル3つ
    const s2 = game("invalid_3sym")
    putNexus(s2, "p1", ARES, 1)
    const a2 = putSpirit(s2, "p1", KAKUJIN, 1)
    const b2 = putSpirit(s2, "p1", T_KAKU_3SYM, 1)
    assert(canCoAttackPair(s2, "p1", a2, b2) !== null, "シンボル3つは不可")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: a2.instanceId, coAttackerInstanceIds: [b2.instanceId] }) !== null, "シンボル3つはサーバー拒否")

    // 2c. ネクサスがLv1（コア0）
    const s3 = game("invalid_lv1")
    putNexus(s3, "p1", ARES, 0)
    const a3 = putSpirit(s3, "p1", KAKUJIN, 1)
    const b3 = putSpirit(s3, "p1", KAKUJIN, 1)
    assert(canCoAttackPair(s3, "p1", a3, b3) !== null, "アレスLv1は不可")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: a3.instanceId, coAttackerInstanceIds: [b3.instanceId] }) !== null, "アレスLv1はサーバー拒否")

    // 2d. 片方が疲労
    const s4 = game("invalid_rested")
    putNexus(s4, "p1", ARES, 1)
    const a4 = putSpirit(s4, "p1", KAKUJIN, 1, false)
    const b4 = putSpirit(s4, "p1", KAKUJIN, 1, true)
    assert(canCoAttackPair(s4, "p1", a4, b4) !== null, "片方疲労は不可")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: a4.instanceId, coAttackerInstanceIds: [b4.instanceId] }) !== null, "片方疲労はサーバー拒否")
}

console.log("=== 3. Q22998: 2体のアタック時効果はターンプレイヤーが順番を選ぶ ===")
{
    const s = game("q22998", true)
    putNexus(s, "p1", ARES, 1)
    const spA = putSpirit(s, "p1", T_KAKU_A, 1)
    const spB = putSpirit(s, "p1", T_KAKU_B, 1)
    const handBefore = s.players.p1.hand.length
    const resBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "attack", instanceId: spA.instanceId, coAttackerInstanceIds: [spB.instanceId] })
    assert(err === null, `同時アタック宣言が成功すること: ${err}`)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.triggerOrder !== undefined, `2体のアタック時効果で triggerOrder が開くこと (kind=${s.pendingChoice?.kind})`)
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.triggerOrder) {
        const opts = s.pendingChoice.options ?? []
        const cards = s.pendingChoice.triggerOrder.cards ?? []
        assert(opts.length === 2, `選択肢が2つあること (got=${opts.length})`)
        const idxB = cards.findIndex((c) => c?.cardId === T_KAKU_B)
        assert(idxB >= 0, "Bのアタック時効果が候補にあること")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opts[idxB]! }) === null, "Bを先に解決")
        assert(s.players.p1.reserve === resBefore + 1, "Bのコア+1が解決されること")
        assert(s.players.p1.hand.length === handBefore + 1, "続けてAの1ドローも解決されること")
    }
    assert(s.isFlashTiming && s.battle !== null && s.battle.blockerInstanceId === null, "両方解決後にブロック前フラッシュへ進むこと")
}

console.log("=== 4. Q22999 & Q23000: 指定アタックは1体のみ＆ブロック前フラッシュを飛ばす ===")
{
    const s = game("q22999_23000")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_DIRECT, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_DIRECT, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] })
    assert(err === null, `同時アタックが成功すること: ${err}`)
    assert(s.battle !== null, "バトルが継続していること")
    // Q22999: ブロック前フラッシュを飛ばしてブロック成立後のフラッシュに入る
    assert(s.isFlashTiming && s.battle?.blockerInstanceId !== null, `指定アタックでブロック前フラッシュを飛ばし、ブロック確定後のフラッシュに入ること (isFlash=${s.isFlashTiming}, blocker=${s.battle?.blockerInstanceId})`)
    assert(s.battle?.blockerInstanceId === opp1.instanceId || s.battle?.blockerInstanceId === opp2.instanceId, "相手1体が指定ブロックされていること")
    // Q23000: 2体目の指定アタックは不発なので疲労した相手は1体のみ
    const restedOppCount = s.players.p2.field.spirits.filter((sp) => sp.isRested).length
    assert(restedOppCount === 1, `指定ブロックされたのは1体だけであること (rested=${restedOppCount})`)
}

console.log("=== 4b. 2枚目だけが指定アタックしたら、ブロックされるのは2枚目 ===")
{
    const s = game("q22999_second")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_DIRECT, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック宣言が成功すること")
    assert(s.battle?.blockerInstanceId === opp.instanceId, "指定した相手がブロックしていること")
    assert(s.battle?.attackerInstanceId === sp2.instanceId && s.battle?.coAttackerInstanceIds?.[0] === sp1.instanceId, "ブロックされているのが、指定した2枚目であること")
}

console.log("=== 5. Q23001 & Q23006: 2体ともブロックされない→フラッシュ無し・順番選択・ライフ減少後バーストは2体目後に1回 ===")
{
    const s = game("q23001_23006", true)
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1) // 1シンボル
    const sp2 = putSpirit(s, "p1", T_KAKU_B, 1) // 2シンボル（アタック時コア+1）
    placeBurst(s, "p2", LIFE_BURST)
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] })
    assert(err === null, `同時アタック成功: ${err}`)
    closeFlash(s)
    assert(!s.isFlashTiming && s.battle !== null && s.battle.blockerInstanceId === null, "ブロック宣言段階にいること")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手はライフで受ける")
    // ブロック後フラッシュは無い → ターンプレイヤーがどちらのシンボルから減らすか選ぶ（kind:"target"）
    assert(!s.isFlashTiming, "2体ともブロックされないときはブロック後フラッシュが無いこと")
    assert(s.pendingChoice?.kind === "target", `どちらのシンボルから減らすか選択が出ること (got=${s.pendingChoice?.kind})`)
    if (s.pendingChoice?.kind === "target") {
        assert((s.pendingChoice.candidates ?? []).includes(sp2.instanceId), "sp2が候補にあること")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp2.instanceId }) === null, "sp2を先に選択")
    }
    // 2体分のライフ（2+1=3）がすべて減った後に、「ライフ減少後」バーストが1回だけ聞かれる
    assert(s.players.p2.life === 2, `2体分（2+1）で相手ライフが5→2になっていること (life=${s.players.p2.life})`)
    assert(s.pendingChoice?.burstActivate !== undefined, `2体分の減少後にライフ減少後バースト確認が出ること (kind=${s.pendingChoice?.kind})`)
    // バーストを見送る → 2回目は聞かれずバトル終了
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "バーストを見送る")
    assert(s.pendingChoice === null, `2回目のバースト確認は出ないこと (got=${s.pendingChoice?.kind})`)
    assert(s.battle === null, "バトルが終了していること")
}

console.log("=== 6. Q23002 & Q23007: 1体ブロック→フラッシュ4→もう1体のライフ減少でBP変動→段5終了時点のBPで破壊 ===")
{
    const s = game("q23002_23007")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_OPP_LOST, 1) // BP3000、相手ライフ減少時にBP+5000(→8000)＆1ドロー
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1) // BP3000、シンボル1（ブロックされずライフを減らす）
    const blk = putSpirit(s, "p2", T_BIG_BLOCKER, 1) // BP6000
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    const brErr = handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: sp1.instanceId })
    assert(brErr === null, `sp1 へのブロックが成功すること: ${brErr}`)
    assert(s.isFlashTiming && s.battle?.blockerInstanceId === blk.instanceId, "ブロック後フラッシュに入ること")
    closeFlash(s)
    assert(s.players.p2.life === 4, `ブロックされなかったsp2で相手ライフが4になること (life=${s.players.p2.life})`)
    assert(s.players.p1.hand.length === handBefore + 1, "Q23009: sp1の相手ライフ減少時1ドローも発火すること")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sp1.instanceId), "Q23007: BP逆転したsp1が生存すること")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blk.instanceId), "Q23007: BPが低くなったブロッカーが破壊されること")
    assert(s.battle === null, "バトルが終了していること")
}

console.log("=== 7. Q23003: アタックの代価（BS49-085 荒波霊刃アラナミ）は1回分 ===")
{
    const s = game("q23003")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    // p2 のメインステップで創界神アポローンにアラナミを合体させる
    s.turnPlayer = "p2"
    s.phase = "main"
    const oppGw = putNexus(s, "p2", GW_APOLLO, 1)
    const brave = putSpirit(s, "p2", ARANAMI, 1)
    const combErr = handleAction(s, "p2", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: oppGw.instanceId })
    assert(combErr === null, `アラナミ合体が成功すること: ${combErr}`)
    // p1 のアタックステップへ戻す
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    const err = handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] })
    assert(err === null, `代価1コア払って同時アタック成功すること: ${err}`)
    assert(s.players.p1.reserve === 4, `リザーブから支払うのは1回分（1コア）だけであること (reserve=${s.players.p1.reserve})`)
    assert(s.players.p1.trashCores === 1, `トラッシュに置かれたのは1コアであること (trash=${s.players.p1.trashCores})`)
}

console.log("=== 8. Q23004 & Q23005: 宣言後に条件を外れてもアレスが離れてもLv1になっても継続 ===")
{
    // Q23004: 宣言後にシンボル+2して合計3シンボルになっても継続
    const s0 = game("q23004_sym3")
    putNexus(s0, "p1", ARES, 1)
    const spA = putSpirit(s0, "p1", KAKUJIN, 1) // 1シンボル → フラッシュで+2→3シンボル
    const spB = putSpirit(s0, "p1", KAKUJIN, 1) // 1シンボル
    s0.players.p1.hand = [T_ADD_2SYM_MAGIC]
    assert(handleAction(s0, "p1", { type: "attack", instanceId: spA.instanceId, coAttackerInstanceIds: [spB.instanceId] }) === null, "同時アタック")
    assert(handleAction(s0, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s0, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "シンボル+2マジック使用")
    closeFlash(s0)
    assert(handleAction(s0, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s0.players.p2.life === 1, `Q23004: 3シンボルになっても継続し、3+1=4点減ってライフ1になること (life=${s0.players.p2.life})`)

    // Q23005: 宣言後にアレスを破壊しても、そのまま2体分のライフ減少まで続く
    const s1 = game("q23005_destroy")
    const ares1 = putNexus(s1, "p1", ARES, 1)
    const sp1 = putSpirit(s1, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s1, "p1", KAKUJIN, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    destroyNexus(s1, "p1", ares1.instanceId)
    assert(s1.battle !== null && s1.battle.coAttackerInstanceIds?.[0] === sp2.instanceId, "アレスが離れてもバトル継続")
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s1.players.p2.life === 3, `アレス離脱後も2体分ライフが減ること (life=${s1.players.p2.life})`)

    // Q23005: 宣言後にアレスがLv1(コア0)になっても継続
    const s2 = game("q23005_lv1")
    const ares2 = putNexus(s2, "p1", ARES, 1)
    const sp3 = putSpirit(s2, "p1", KAKUJIN, 1)
    const sp4 = putSpirit(s2, "p1", KAKUJIN, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp3.instanceId, coAttackerInstanceIds: [sp4.instanceId] }) === null, "同時アタック")
    ares2.cores = 0
    refreshLevelAsOverrides(s2)
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s2.players.p2.life === 3, `アレスLv1後も2体分ライフが減ること (life=${s2.players.p2.life})`)
}

console.log("=== 9. Q23008: onLifeDealt はその個体自身がライフを減らしたときだけ発揮 ===")
{
    const s = game("q23008")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_ON_DEALT, 1) // ブロックされる
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1) // ブロックされずライフを減らす
    const blk = putSpirit(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: sp1.instanceId }) === null, "sp1をブロック")
    closeFlash(s)
    assert(s.players.p2.life === 4, "sp2がライフを減らすこと")
    assert(s.players.p1.hand.length === handBefore, `sp1はライフを減らしていないので onLifeDealt が発火しないこと (hand=${s.players.p1.hand.length})`)
}

console.log("=== 10. Q23010: アタック中の対象指定（1体なら2体から選択・すべてなら2体とも） ===")
{
    // 10a. 単体指定：候補に2体とも出て、選んだ1体だけ破壊される
    const s1 = game("q23010_single", true)
    putNexus(s1, "p1", ARES, 1)
    const sp1 = putSpirit(s1, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s1, "p1", KAKUJIN, 1)
    s1.players.p2.hand = [T_SINGLE_ATK_DESTROY]
    assert(handleAction(s1, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(isAttacking(s1, sp1.instanceId) && isAttacking(s1, sp2.instanceId), "2体とも isAttacking が真")
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "単体破壊マジック使用")
    assert(s1.pendingChoice?.kind === "target", `2体が候補に出て target 選択になること (got=${s1.pendingChoice?.kind})`)
    if (s1.pendingChoice?.kind === "target") {
        assert((s1.pendingChoice.candidates ?? []).length === 2, `候補が2体であること (got=${s1.pendingChoice.candidates?.length})`)
        assert(handleAction(s1, "p2", { type: "resolveChoice", instanceId: sp2.instanceId }) === null, "sp2を選択")
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === sp1.instanceId), "選ばれなかったsp1は残ること")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === sp2.instanceId), "選ばれたsp2は破壊されること")
    // Q22290: ブロック前フラッシュが閉じた時点で残った sp1 に1本化されてバトル継続
    closeFlash(s1)
    assert(s1.battle !== null && s1.battle.attackerInstanceId === sp1.instanceId && s1.battle.coAttackerInstanceIds === undefined, "残ったsp1でバトル継続")

    // 10b. 「すべて」指定：2体とも破壊され、フラッシュ①終了後にバトル終了
    const s2 = game("q23010_all")
    putNexus(s2, "p1", ARES, 1)
    const sp3 = putSpirit(s2, "p1", KAKUJIN, 1)
    const sp4 = putSpirit(s2, "p1", KAKUJIN, 1)
    s2.players.p2.hand = [T_ALL_ATK_DESTROY]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp3.instanceId, coAttackerInstanceIds: [sp4.instanceId] }) === null, "同時アタック")
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "全体破壊マジック使用")
    assert(s2.players.p1.field.spirits.length === 0, `2体とも破壊されること (left=${s2.players.p1.field.spirits.length})`)
    closeFlash(s2)
    assert(s2.battle === null, "両方離れたのでバトルが終了すること")
}

console.log("=== 11. Q23011: ただちにバトルを終了させるは2体とも終了 ===")
{
    const s = game("q23011")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    s.players.p2.hand = [LARK_DRIVE]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ラークドライブ使用")
    assert(s.battle === null, "2体ともただちにバトル終了すること")
    assert(s.players.p2.life === 5, "どちらもライフを減らさないこと")
}

console.log("=== 12. Q23012: ブロックされないもう1体は「ブロックされない効果を持つ」扱いではない ===")
{
    const s = game("q23012")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [RED_VOICE]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: sp1.instanceId }) === null, "sp1をブロック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "レッドボイス使用")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sp2.instanceId), "Q23012: ブロックされていないsp2はレッドボイスで破壊されないこと")
}

console.log("=== 13. Q23013: 必ずブロックされるスピリット2体では同時アタック宣言できない ===")
{
    const s = game("q23013")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1) // BP3000 <= 10000
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1) // BP3000 <= 10000
    putSpirit(s, "p2", RAKAN, 2) // Lv2: BP10000以下はラカンに指定アタック必須
    assert(canCoAttackPair(s, "p1", sp1, sp2) !== null, "Q23013: 共有判定で同時アタック不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) !== null, "Q23013: サーバー拒否")
}

console.log("=== 14. Q27668: 他のカードの『〜がアタックしたとき』は2体合致しても1回だけ＆アタック回数は1 ===")
{
    const s = game("q27668")
    putNexus(s, "p1", ARES, 1)
    putNexus(s, "p1", T_WATCHER_ATTACK, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(s.players.p1.hand.length === handBefore + 1, `Q27668: 2体とも殻人でも1回だけドローすること (draw=${s.players.p1.hand.length - handBefore})`)
    assert(s.attacksThisTurn === 1, `アタック回数のカウントは1回分であること (attacksThisTurn=${s.attacksThisTurn})`)
}

console.log("=== 15. バトル中にブロックされた側が離れても、もう1体はライフを減らす ===")
{
    const s = game("leave_mid_battle")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: sp1.instanceId }) === null, "sp1をブロック")
    assert(s.isFlashTiming && s.battle?.blockerInstanceId === blk.instanceId, "ブロック後フラッシュに入る")
    destroySpirit(s, "p1", sp1.instanceId)
    assert(s.battle !== null, "sp2が残っているのでバトル継続")
    closeFlash(s)
    assert(s.players.p2.life === 4, `ブロックされたsp1が離れてもsp2がライフを減らすこと (life=${s.players.p2.life})`)
    assert(s.battle === null, "バトル終了")
}

console.log("=== 16. AI受ける側：2体同時アタックに対してブロック先選択／ライフ受けを選んで止まらない ===")
{
    const s = game("ai_defender")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_B, 1) // 2シンボル
    putSpirit(s, "p2", T_BIG_BLOCKER, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    assert(!s.isFlashTiming && s.battle !== null && s.battle.blockerInstanceId === null, "ブロック宣言段階")
    const legal = enumerateLegalMoves(s, "p2")
    const blockMoves = legal.filter((m) => m.action.type === "block")
    assert(blockMoves.length === 2, `ブロッカー1体に対して2体のアタック先それぞれへのブロック手が列挙されること (got=${blockMoves.length})`)
    const chosen = decideAiAction(s, "p2")
    assert(chosen !== null, "AIが有効な手を選ぶこと")
    if (chosen) {
        const resErr = handleAction(s, "p2", chosen.action)
        assert(resErr === null, `AIが選んだ手がサーバーで受理されること: ${resErr}`)
    }
}

console.log("=== 17. リザーブのコア支払い（SD16-004・Q23003）：2体目だけ合致でも1回支払い＆2体合致でも1回だけ ===")
{
    // 戻すと落ちる場面：1体目コスト5（条件外）＋2体目コスト3（SD16-004条件内）→ 1コア支払い必須
    const s = game("toll_second_only")
    putNexus(s, "p1", ARES, 1)
    putSpirit(s, "p2", "SD16-004", 2) // Lv2: コスト3以下の相手スピリットのアタックにリザーブ1コア
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1) // コスト5
    const sp2 = putSpirit(s, "p1", T_KAKU_A, 1) // コスト3
    s.players.p1.reserve = 0
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) !== null, "2体目だけコスト3以下でもリザーブ0なら宣言不可")
    s.players.p1.reserve = 2
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "リザーブがあれば同時アタック成立")
    assert(s.players.p1.reserve === 1 && s.players.p1.trashCores === 1, `2体目だけ合致でもリザーブ1個をトラッシュに置くこと (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
}
{
    // 動く場面：2体ともコスト3以下でも発生源1つにつき1回だけ（Q23003）
    const s = game("toll_both_match")
    putNexus(s, "p1", ARES, 1)
    putSpirit(s, "p2", "SD16-004", 2)
    const sp1 = putSpirit(s, "p1", T_KAKU_A, 1) // コスト3
    const sp2 = putSpirit(s, "p1", T_KAKU_A, 1) // コスト3
    s.players.p1.reserve = 2
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "2体ともコスト3以下で同時アタック")
    assert(s.players.p1.reserve === 1 && s.players.p1.trashCores === 1, `2体合致しても1コアだけ支払い (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
}

console.log("=== 18. 手札破棄アタック（BSC31-052）＆選択待ち再開で2体目が維持される ===")
{
    // 戻すと落ちる場面：1体目コスト5（条件外）＋2体目コスト2（BSC31-052条件内）＆対話モードで再開後も2体同時アタック
    const s = game("discard_toll_resume", true)
    putNexus(s, "p1", ARES, 1)
    putNexus(s, "p2", "BSC31-052", 0) // Lv1: コスト3以下の相手スピリットのアタックに手札1枚破棄
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1) // コスト5
    const sp2 = putSpirit(s, "p1", T_KAKU_COST2, 1) // コスト2
    s.players.p1.hand = []
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) !== null, "2体目だけコスト3以下でも手札0なら宣言不可")
    s.players.p1.hand = [VANILLA, KAKUJIN]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "手札破棄選択待ちに入る")
    assert(s.pendingChoice?.attackDiscardPick !== undefined, "attackDiscardPick 選択待ちが立つ")
    assert(s.pendingChoice?.attackDiscardPick?.coAttackerInstanceIds?.[0] === sp2.instanceId, "attackDiscardPick に2体目が載っている")
    const cardIdx = s.pendingChoice!.cardIndices![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: cardIdx }) === null, "手札を1枚選んで破棄")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "手札1枚が破棄されること")
    assert(s.battle?.attackerInstanceId === sp1.instanceId && s.battle?.coAttackerInstanceIds?.[0] === sp2.instanceId, "選択待ち再開後も2体同時アタックが維持されること")
}
{
    // 動く場面：2体ともコスト3以下でも1枚破棄で成立
    const s = game("discard_toll_both")
    putNexus(s, "p1", ARES, 1)
    putNexus(s, "p2", "BSC31-052", 0)
    const sp1 = putSpirit(s, "p1", T_KAKU_COST2, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_COST2, 1)
    s.players.p1.hand = [VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "手札1枚で2体同時アタック成立")
    assert(s.players.p1.hand.length === 0 && s.battle?.coAttackerInstanceIds?.[0] === sp2.instanceId, "1枚だけ破棄して2体同時アタック")
}

console.log("=== 19. 自己コア支払い（BSC22-105）：2体それぞれが払い、払えない方がいれば宣言不可 ===")
{
    // 動く場面：BSC22-105 Lv2（アタックするスピリットのコア2個をトラッシュ＋コア1個アタック不可）で2体とも4コア → それぞれ2コア払う
    const s = game("self_core_toll_ok")
    putNexus(s, "p1", ARES, 1)
    putNexus(s, "p2", "BSC22-105", 3) // Lv2
    const sp1 = putSpirit(s, "p1", KAKUJIN, 4)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 4)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "2体とも4コアなら同時アタック成立")
    assert(sp1.cores === 2 && sp2.cores === 2 && s.players.p1.trashCores === 4, `2体それぞれ2コアずつトラッシュに置くこと (sp1=${sp1.cores}, sp2=${sp2.cores}, trash=${s.players.p1.trashCores})`)
}
{
    // 戻すと落ちる場面：1体目は4コアだが2体目が2コア（払うと消滅）または3コア（払うとコア1で不可）→ 宣言拒否
    const s = game("self_core_toll_reject")
    putNexus(s, "p1", ARES, 1)
    putNexus(s, "p2", "BSC22-105", 3) // Lv2
    const sp1 = putSpirit(s, "p1", KAKUJIN, 4)
    const sp2 = putSpirit(s, "p1", KAKUJIN, 2)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) !== null, "2体目が消滅するなら同時アタック不可")
    sp2.cores = 3
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) !== null, "2体目が支払い後コア1になるなら同時アタック不可")
}

console.log("=== 20. アタックしたスピリットを条件に見る入口3つ（CB04-055・SD46-005・BS49-060） ===")
{
    // 20a: offerImmediateBurst（CB04-055）— 2体目だけ「ビルド」を含む（戻すと落ちる）＆2体とも含む（1回だけ発動）
    const s = game("immediate_burst_second")
    putNexus(s, "p1", ARES, 1)
    placeBurst(s, "p1", "CB04-055")
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_BUILD, 1)
    const foe = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((x) => x.cardId === "CB04-055"), "2体目だけ条件合致でもCB04-055即時バーストが発動・召喚されること")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "CB04-055の破壊効果が解決していること")
}
{
    // 20b: offerBurstSetSummon（SD46-005）— 2体目だけ「神皇」（戻すと落ちる）＆2体とも「神皇」（1回だけ提示）
    const s = game("burst_set_summon_second", true)
    putNexus(s, "p1", ARES, 1)
    placeBurst(s, "p1", "SD46-005")
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_SHINOU, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(s.pendingChoice?.burstSetSummon?.cardId === "SD46-005", "2体目だけ神皇でもSD46-005のセット召喚確認が出ること")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "使わない" }) === null, "使わないを選べる")
    assert(s.pendingChoice?.burstSetSummon === undefined, "2回目は提示されないこと")
}
{
    // 20b-2: 2体とも「神皇」でも SD46-005 の提示は1回だけ
    const s = game("burst_set_summon_both", true)
    putNexus(s, "p1", ARES, 1)
    placeBurst(s, "p1", "SD46-005")
    const sp1 = putSpirit(s, "p1", T_KAKU_SHINOU, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_SHINOU, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert(s.pendingChoice?.burstSetSummon?.cardId === "SD46-005", "SD46-005の提示が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "使わない" }) === null, "使わないを選ぶ")
    assert(s.pendingChoice?.burstSetSummon === undefined, "2体とも神皇でも1回だけ提示されること")
}
{
    // 20c: recordOpponentAttackSummonCandidates（BS49-060：相手コスト2アタック時）— 2体目だけコスト2（戻すと落ちる）＆2体ともコスト2（候補1件）
    const s = game("opp_atk_summon_second", true)
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", KAKUJIN, 1) // コスト5
    const sp2 = putSpirit(s, "p1", T_KAKU_COST2, 1) // コスト2
    s.players.p2.hand = ["BS49-060"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert((s.battle?.opponentAttackSummonCandidates?.length ?? 0) === 1, `2体目だけコスト2でもBS49-060が候補に載ること (got=${s.battle?.opponentAttackSummonCandidates?.length ?? 0})`)
}
{
    const s = game("opp_atk_summon_both", true)
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_COST2, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_COST2, 1)
    s.players.p2.hand = ["BS49-060"]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    assert((s.battle?.opponentAttackSummonCandidates?.length ?? 0) === 1, `2体ともコスト2でもBS49-060の候補は1件だけ (got=${s.battle?.opponentAttackSummonCandidates?.length ?? 0})`)
}

console.log("=== 21. 指定アタック時の2体目の『このスピリットのバトル時』（blockDeclared.ts・Q22997） ===")
{
    // 戻すと落ちる場面：1体目が指定アタック、2体目が onBattleStart（1ドロー）→ 指定アタックのブロック確定時に2体目の onBattleStart が発揮する
    const s = game("directed_co_battle_start")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_CAN_DIRECT, 1)
    const sp2 = putSpirit(s, "p1", T_KAKU_BATTLE_START, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, targetSpiritInstanceId: blk.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "指定同時アタック")
    assert(s.battle?.blockerInstanceId === blk.instanceId, "指定アタックのブロックが確定している")
    assert(s.players.p1.hand.length === handBefore + 1, `指定アタックのブロック確定時に2体目の onBattleStart が発揮して1ドローすること (draw=${s.players.p1.hand.length - handBefore})`)
    closeFlash(s)
    assert(s.players.p1.hand.length === handBefore + 1, "2重発揮しないこと")
}

console.log("=== 22. 複数体ブロック途中（pendingBlockerIds）では別のアタック先を送れない ===")
{
    const s = game("multi_block_lock_target")
    putNexus(s, "p1", ARES, 1)
    const sp1 = putSpirit(s, "p1", T_KAKU_MULTI_BLK, 1) // 2体ブロック要求
    const sp2 = putSpirit(s, "p1", KAKUJIN, 1)
    const blk1 = putSpirit(s, "p2", VANILLA, 1)
    const blk2 = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId, coAttackerInstanceIds: [sp2.instanceId] }) === null, "同時アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk1.instanceId, targetAttackerInstanceId: sp1.instanceId }) === null, "1体目ブロック宣言（sp1）")
    assert((s.battle?.pendingBlockerIds ?? []).includes(blk1.instanceId), "pendingBlockerIds に1体目が積まれる")
    assert(handleAction(s, "p2", { type: "block", instanceId: blk2.instanceId, targetAttackerInstanceId: sp2.instanceId }) !== null, "2体目で別のアタック先（sp2）を送ると拒否されること")
    assert(handleAction(s, "p2", { type: "block", instanceId: blk2.instanceId, targetAttackerInstanceId: sp1.instanceId }) === null, "同じアタック先（sp1）なら2体目ブロック宣言が通ること")
    assert(s.battle?.blockerInstanceId === blk1.instanceId, "2体揃ってブロック成立")
}

for (const id of TEST_IDS) CARD_DB.delete(id)

console.log("すべてのチェックに合格しました 🎉（part2220）")
