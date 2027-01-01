// smoke パート2458（BS54 u14 4枚8面：BS54-062/065/066/TX04 ＋ F54A-10・F54A-11・使用中マジック転醒）
import { act, assert, createGame, effectiveBp, enableSoulCore, getCard, handleAction, placeBurst, putOnField, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB, currentLevel } from "../../server/src/logic/GameState"
import type { CardData, CardInstance, PlayerId } from "../../server/src/type"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { instBaseCost, instColors, instanceSymbolMarks } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RYUKISHI_C3 = "BS54-010" // 竜騎士（実カードが見つからない場合に備え一時カードも併用）

// 検証用の一時カード（終了時に必ず削除する）
const T_RYUKISHI_LOW = "TEST-P2458-RYULOW" // コスト2・紫・名前に「竜騎士」（解封不可）
const T_RYUKISHI_C3 = "TEST-P2458-RYUC3" // コスト3・紫・名前に「竜騎士」・アタック時相手スピリットコア1個リザーブ＆破壊起動
const T_RYUKIOU_C5 = "TEST-P2458-RYUKIOU" // コスト5・紫・名前に「龍騎皇」（左右合体条件の確認用）
const T_PURPLE_NON_RYU = "TEST-P2458-PNONRYU" // コスト3・紫・竜騎士を含まない・コア除去持ち
const T_HEAVY_PURPLE = "TEST-P2458-HVYPURP" // 相手スピリット：【重装甲：紫】持ち（BP3000）
const T_DOMA_LOW = "TEST-P2458-DOMALOW" // コスト2・黄・導魔（解封不可）
const T_DOMA_C5 = "TEST-P2458-DOMAC5" // コスト5・黄1色・導魔/起幻（解封可・回収可・1コスト召喚可）
const T_DOMA_C7 = "TEST-P2458-DOMAC7" // コスト7・黄1色・導魔（1コスト召喚不可）
const T_MULTI_KIGEN = "TEST-P2458-MULTIKIG" // コスト4・黄+赤多色・起幻（BS54-065回収不可）
const T_TOSHIN_C3 = "TEST-P2458-TOSHINC3" // コスト3・青単色・闘神・ドロー効果持ち
const T_WBS_MULTI = "TEST-P2458-WBSMULTI" // コスト4・青+赤多色・名前に「WBS」・ドロー効果持ち
const T_RED_DRAW = "TEST-P2458-REDDRAW" // コスト3・赤単色・ドロー効果持ち
const T_OPP_HAND_WATCH = "TEST-P2458-HANDWATCH" // 相手スピリット：【装甲：青】持ち・相手の手札増加時1ドロー
const T_OPP_HAND_BURST = "TEST-P2458-HANDBURST" // 相手バースト：相手の効果で相手の手札が増えた後1ドロー
const T_OPP_SP_C3 = "TEST-P2458-OPPSPC3" // 相手コスト3スピリット（BP5000）
const T_OPP_SP_C6 = "TEST-P2458-OPPSPC6" // 相手コスト6スピリット（BP6000）
const T_OPP_SP_C8_ARMOR_BLUE = "TEST-P2458-OPPSPC8B" // 相手コスト8スピリット・【重装甲：青】（Q23183）
const T_OPP_ULT_C5 = "TEST-P2458-OPPULTC5" // 相手コスト5アルティメット（BP7000）
const T_OPP_ULT_C9 = "TEST-P2458-OPPULTC9" // 相手コスト9アルティメット（BP12000）
const T_HOST_C5 = "TEST-P2458-HOSTC5" // コスト5・赤・Lv1(1)/Lv2(3)/Lv3(5)（BS54-TX04_B 合体先）
const T_HOST_C4 = "TEST-P2458-HOSTC4" // コスト4・赤（BS54-TX04_B 合体不可）
const T_OPP_BP6000 = "TEST-P2458-BP6000" // 相手BP6000スピリット（BP-7000で破壊）
const T_OPP_BP8000 = "TEST-P2458-BP8000" // 相手BP8000スピリット（BP-7000で残る）
const T_OPP_REMAIN = "TEST-P2458-REMAIN" // 相手BP5000スピリット：破壊されるとき疲労状態でフィールドに残る（Q25791）
const T_OPP_TOHAND = "TEST-P2458-TOHAND" // 相手BP5000スピリット：破壊されるとき手札に戻る（Q25791）
const T_WATCH_VANISH = "TEST-P2458-WVANISH" // 自分のスピリット消滅時1ドロー（Q25789：消滅しても反応しない確認）
const T_WATCH_SUMMON = "TEST-P2458-WSUMMON" // 自分のブレイヴ召喚時1ドロー（Q1319：合体転醒は召喚でない確認）
const T_CAST_TRASH = "TEST-P2458-CASTTRASH" // トラッシュの黄マジックを使用するスピリット（Q25792）
const T_NEXUS_PLAIN = "TEST-P2458-NEXUS" // 通常ネクサス（Q25789：ネクサスのコアはスピリット状態に置けない確認）
const T_OPP_2SYM = "TEST-P2458-OPP2SYM" // 相手ダブルシンボルスピリット（Q25790 テスト用）

const tempCards: CardData[] = [
    {
        cardId: T_RYUKISHI_LOW,
        name: "テスト竜騎士低コスト",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RYUKISHI_C3,
        name: "テスト竜騎士アタック",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RYUKIOU_C5,
        name: "テスト龍騎皇ホスト",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PURPLE_NON_RYU,
        name: "テスト紫スピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_HEAVY_PURPLE,
        name: "テスト重装甲紫",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【重装甲：紫】",
        effects: [
            {
                id: `${T_HEAVY_PURPLE}-e1`,
                kind: "keyword",
                keyword: "heavyArmor",
                levels: [1],
                colors: ["purple"],
            },
        ],
    },
    {
        cardId: T_DOMA_LOW,
        name: "テスト導魔コスト2",
        type: "spirit",
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["導魔", "起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_DOMA_C5,
        name: "テスト導魔コスト5",
        type: "spirit",
        colors: ["yellow"],
        cost: 5,
        reduction: ["yellow", "yellow"],
        family: ["導魔", "起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_DOMA_C7,
        name: "テスト導魔コスト7",
        type: "spirit",
        colors: ["yellow"],
        cost: 7,
        reduction: [],
        family: ["導魔", "起幻"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MULTI_KIGEN,
        name: "テスト多色起幻",
        type: "spirit",
        colors: ["yellow", "red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_TOSHIN_C3,
        name: "テスト闘神単色青",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["闘神", "起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_WBS_MULTI,
        name: "テストWBS多色青赤",
        type: "spirit",
        colors: ["blue", "red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RED_DRAW,
        name: "テスト赤単色スピリット",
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
        effects: [],
    },
    {
        cardId: T_OPP_HAND_WATCH,
        name: "テスト装甲青手札増加監視",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【装甲：青】相手の手札が増えたとき1ドロー",
        effects: [
            {
                id: `${T_OPP_HAND_WATCH}-e1`,
                kind: "keyword",
                keyword: "armor",
                levels: [1],
                colors: ["blue"],
            },
            {
                id: `${T_OPP_HAND_WATCH}-e2`,
                kind: "fieldEvent",
                event: "opponentHandAdded",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_HAND_BURST,
        name: "テスト手札増加バースト",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【バースト：相手の効果によって相手の手札が増えた後】1ドロー",
        effects: [
            {
                id: `${T_OPP_HAND_BURST}-e1`,
                kind: "burst",
                event: "opponentHandAdded",
                byOpponentEffectOnly: true,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_OPP_SP_C3,
        name: "テスト相手スピリットC3",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_SP_C6,
        name: "テスト相手スピリットC6",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_SP_C8_ARMOR_BLUE,
        name: "テスト相手スピリットC8重装甲青",
        type: "spirit",
        colors: ["white"],
        cost: 8,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【重装甲：青】",
        effects: [
            {
                id: `${T_OPP_SP_C8_ARMOR_BLUE}-e1`,
                kind: "keyword",
                keyword: "heavyArmor",
                levels: [1],
                colors: ["blue"],
            },
        ],
    },
    {
        cardId: T_OPP_ULT_C5,
        name: "テスト相手アルティメットC5",
        type: "ultimate",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 7000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_ULT_C9,
        name: "テスト相手アルティメットC9",
        type: "ultimate",
        colors: ["red"],
        cost: 9,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_HOST_C5,
        name: "テスト合体先コスト5",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [
            { level: 1, cores: 1, bp: 4000 },
            { level: 2, cores: 3, bp: 7000 },
            { level: 3, cores: 5, bp: 10000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_HOST_C4,
        name: "テスト合体不可コスト4",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_BP6000,
        name: "テスト相手BP6000",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_BP8000,
        name: "テスト相手BP8000",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_REMAIN,
        name: "テスト破壊時残るスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時フィールドに残る",
        effects: [
            {
                id: `${T_OPP_REMAIN}-e1`,
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "self",
                when: { byOpponentEffect: true },
                revived: { rested: true },
            },
        ],
    },
    {
        cardId: T_OPP_TOHAND,
        name: "テスト破壊時手札に戻るスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "破壊時手札に戻る",
        effects: [
            {
                id: `${T_OPP_TOHAND}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "return", to: "hand", target: "self", count: 1 },
            },
        ],
    },
    {
        cardId: T_WATCH_VANISH,
        name: "テスト消滅監視ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のスピリット消滅時1ドロー",
        effects: [
            {
                id: `${T_WATCH_VANISH}-e1`,
                kind: "fieldEvent",
                event: "anySpiritVanished",
                subjectSide: "own",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_WATCH_SUMMON,
        name: "テストブレイヴ召喚監視",
        type: "nexus",
        nexusKind: "normal",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "自分のブレイヴ召喚時1ドロー",
        effects: [
            {
                id: `${T_WATCH_SUMMON}-e1`,
                kind: "fieldEvent",
                event: "ownSpiritSummoned",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_CAST_TRASH,
        name: "テストトラッシュ使用スピリット",
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["導魔"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_NEXUS_PLAIN,
        name: "テスト通常ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_2SYM,
        name: "テスト相手2シンボル",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of tempCards) CARD_DB.set(c.cardId, c)

function freshGame(interactive = false): GameState {
    const s = createGame("p2458", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainChoices(s: GameState, picker?: (pc: NonNullable<GameState["pendingChoice"]>) => { option?: string; targetInstanceId?: string; cardIndex?: number; skip?: true } | null): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 40) {
        const pc = s.pendingChoice
        const custom = picker?.(pc)
        if (custom !== undefined && custom !== null) {
            if (custom.skip) {
                const err = act(s, pc.pid, { type: "resolveChoice" })
                assert(err === null, `resolveChoice(skip)失敗: ${err ?? ""}`)
            } else if (custom.option !== undefined) {
                const err = act(s, pc.pid, { type: "resolveChoice", option: custom.option })
                assert(err === null, `resolveChoice(option=${custom.option})失敗: ${err ?? ""}`)
            } else if (custom.targetInstanceId !== undefined) {
                const err = act(s, pc.pid, { type: "resolveChoice", instanceId: custom.targetInstanceId })
                assert(err === null, `resolveChoice(target=${custom.targetInstanceId})失敗: ${err ?? ""}`)
            } else if (custom.cardIndex !== undefined) {
                const err = act(s, pc.pid, { type: "resolveChoice", cardIndex: custom.cardIndex })
                assert(err === null, `resolveChoice(cardIndex=${custom.cardIndex})失敗: ${err ?? ""}`)
            }
            continue
        }
        const moves = enumerateLegalMoves(s, pc.pid)
        assert(moves.length > 0, `pendingChoice(${pc.kind}: ${pc.prompt}) で合法手なし`)
        const err = act(s, pc.pid, moves[0]!.action)
        assert(err === null, `合法手失敗(${pc.prompt}): ${err ?? ""}`)
    }
    assert(guard < 40, "drainChoices 無限ループ")
}

try {
    console.log("=== パート2458：BS54 u14 4枚8面＋F54A-10・F54A-11・使用中マジック転醒 ===")
    void RYUKISHI_C3

    // =========================================================================
    // 1. BS54-062 / BS54-062_B（竜騎士の創界石 / 竜騎士魔神）＋ F54A-10
    // =========================================================================
    console.log("1-1. BS54-062: 解封（竜騎士コスト3以上）と転醒（コア4個以上・全コアボイド・合体＆2ドロー）")
    {
        const s = freshGame(false)
        const stone = putOnField(s, "p1", "BS54-062", 0)
        // コスト2竜騎士では解封しない
        s.players.p1.hand.push(T_RYUKISHI_LOW)
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト2竜騎士召喚")
        assert(stone.cores === 0, `コスト2竜騎士では解封しない (got ${stone.cores})`)
        // 非竜騎士コスト3でも解封しない
        s.players.p1.hand.push(T_PURPLE_NON_RYU)
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "非竜騎士コスト3召喚")
        assert(stone.cores === 0, `非竜騎士では解封しない (got ${stone.cores})`)
        // コスト3竜騎士で解封し、3個までは転醒せず、4個で転醒する
        stone.cores = 2
        s.players.p1.hand.push(T_RYUKISHI_C3)
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "竜騎士コスト3召喚1")
        assert(stone.cores === 3, `3個到達 (got ${stone.cores})`)
        assert(s.players.p1.field.creationStones.some((x) => x.cardId === "BS54-062"), "コア3個ではまだ転醒しない")

        const handBefore = s.players.p1.hand.length
        s.players.p1.hand.push(T_RYUKISHI_C3)
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "竜騎士コスト3召喚2（4個到達→転醒）")
        assert(s.players.p1.field.creationStones.length === 0, "創界石は裏返って創界石ゾーンから消えた")
        const bInst = s.players.p1.field.combinedBraves.find((b) => b.cardId === "BS54-062_B")!
        assert(bInst !== undefined, "竜騎士魔神に転醒して竜騎士スピリットに合体した")
        assert(bInst.cores === 0, "置かれていたコアすべてはボイドに置かれた")
        assert(countOf(s, "p1") === 1, "転醒でカウント+1")
        assert(s.players.p1.hand.length === handBefore + 2, `転醒時2ドロー (before=${handBefore}, after=${s.players.p1.hand.length})`)
    }

    console.log("1-2. BS54-062: F54A-10（colorlessOnCoreRemove・Q23159）アタックステップのコア除去のみ紫重装甲を突破し解決後色が戻る")
    {
        // (a) 自分のアタックステップ：竜騎士のコア除去で【重装甲：紫】持ち相手スピリットからコアを取れる
        const s = freshGame(false)
        s.phase = "attack"
        putOnField(s, "p1", "BS54-062", 0)
        const ryu = putOnField(s, "p1", T_RYUKISHI_C3, 2)
        const oppArmor = putOnField(s, "p2", T_HEAVY_PURPLE, 2)
        resolveAction(s, "p1", ryu, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
        assert(oppArmor.cores === 1, `アタックステップの竜騎士コア除去で【重装甲：紫】突破 (got ${oppArmor.cores})`)
        assert(instColors(ryu).includes("purple"), "Q23159: 解決後は元の紫色に戻っている")

        // (b) 相手のアタックステップでも働く
        s.turnPlayer = "p2"
        resolveAction(s, "p1", ryu, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
        assert(oppArmor.cores === 0, "相手アタックステップでも竜騎士コア除去で【重装甲：紫】突破")

        // (c) 動かない：メインステップでは【重装甲：紫】に防がれる
        const s2 = freshGame(false)
        s2.phase = "main"
        putOnField(s2, "p1", "BS54-062", 0)
        const ryu2 = putOnField(s2, "p1", T_RYUKISHI_C3, 2)
        const oppArmor2 = putOnField(s2, "p2", T_HEAVY_PURPLE, 2)
        resolveAction(s2, "p1", ryu2, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
        assert(oppArmor2.cores === 2, `メインステップでは【重装甲：紫】に防がれる (got ${oppArmor2.cores})`)

        // (d) 動かない：非竜騎士スピリットはアタックステップでも【重装甲：紫】に防がれる
        s2.phase = "attack"
        const nonRyu = putOnField(s2, "p1", T_PURPLE_NON_RYU, 2)
        resolveAction(s2, "p1", nonRyu, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
        assert(oppArmor2.cores === 2, "非竜騎士スピリットは【重装甲：紫】に防がれる")

        // (e) 動かない：竜騎士でも破壊効果（コア除去でない）は【重装甲：紫】に防がれる
        resolveAction(s2, "p1", ryu2, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppArmor2.instanceId), "破壊効果では【重装甲：紫】を突破しない")
    }

    console.log("1-3. BS54-062_B: 龍騎皇への合体・アタック時無色化(シンボル色保持:Q23161/Q23162)・相手フィールドコア1個リザーブ")
    {
        const s = freshGame(false)
        s.phase = "attack"
        const host = putOnField(s, "p1", T_RYUKIOU_C5, 2)
        const brave = putOnField(s, "p1", "BS54-062_B", 0)
        attachBrave(s, "p1", host, brave, { slot: "left" })
        const oppArmor = putOnField(s, "p2", T_HEAVY_PURPLE, 2)
        const oppStone = putOnField(s, "p2", "BS54-062", 2)

        assert(instColors(host).includes("purple"), "アタック前は紫色")
        assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "龍騎皇＋竜騎士魔神でアタック")
        // アタック中は無色（色配列が空）だがシンボルは紫のまま残り軽減に使える
        assert(instColors(host).length === 0, `Q23161: アタック中は無色 (got ${JSON.stringify(instColors(host))})`)
        assert(instanceSymbolMarks(host).includes("purple"), `Q23162: シンボルの紫は残る (got ${JSON.stringify(instanceSymbolMarks(host))})`)
        const reducedCost = effectiveCost(s, "p1", getCard("BS54-062"))
        assert(reducedCost === 1, `Q23162: 紫シンボル2つ（ホスト+ブレイヴ）でコスト3(軽減2)→1になる (got ${reducedCost})`)
        // 無色化により紫重装甲持ちからコア1個リザーブへ送れる（創界石のコアは対象外）
        assert(oppArmor.cores === 1, `アタック時効果で【重装甲：紫】からコア1個リザーブへ (got ${oppArmor.cores})`)
        assert(oppStone.cores === 2, "創界石のコアは選べない")
    }

    // =========================================================================
    // 2. BS54-065 / BS54-065_B（導魔の創界石 / 導魔神）
    // =========================================================================
    console.log("2-1. BS54-065: アタックステップ開始時（導魔破棄→黄1色起幻スピリット/ネクサス回収。多色は不可）")
    {
        const DOMA_NOT_KIGEN = "BS08-X33"
        assert(getCard(DOMA_NOT_KIGEN).family.includes("導魔") && !getCard(DOMA_NOT_KIGEN).family.includes("起幻"), "前提: 起幻でない導魔")
        const s = freshGame(false)
        putOnField(s, "p1", "BS54-065", 0)
        s.players.p1.hand = [DOMA_NOT_KIGEN] // 「起幻」でない「導魔」（払ったカード自身は回収の条件に合わない）
        s.players.p1.trashCards = [T_MULTI_KIGEN, T_DOMA_C5]
        assert(act(s, "p1", { type: "nextPhase" }) === null, "メイン→アタックステップ開始")
        assert(s.players.p1.hand.includes(T_DOMA_C5), "黄1色・起幻のスピリットを回収した")
        assert(!s.players.p1.hand.includes(T_MULTI_KIGEN), "多色起幻は回収対象外")
        assert(s.players.p1.trashCards.includes(DOMA_NOT_KIGEN), "コストの導魔カードが破棄された")

        // ネクサス（創界石 BS54-065 自身と同種）も黄1色起幻なので回収可
        const s2 = freshGame(false)
        putOnField(s2, "p1", "BS54-065", 0)
        s2.players.p1.hand = [DOMA_NOT_KIGEN]
        s2.players.p1.trashCards = ["BS54-065"]
        assert(act(s2, "p1", { type: "nextPhase" }) === null, "アタックステップ開始（ネクサス回収）")
        assert(s2.players.p1.hand.includes("BS54-065"), "黄1色・起幻の創界石ネクサスも回収できる")
    }

    console.log("2-2. BS54-065 / BS54-065_B: 解封→転醒（コア3個）→転醒時1コスト召喚（コスト6以下導魔）→合体アタック時コスト0＆ライフボイド回復(ターン1回)")
    {
        const s = freshGame(false)
        const stone = putOnField(s, "p1", "BS54-065", 2)
        s.players.p1.trashCards = [T_DOMA_C7, T_DOMA_C5]
        s.players.p1.hand = [T_DOMA_C5]
        s.players.p1.reserve = 10
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "導魔コスト5召喚→解封3個→転醒→合体→トラッシュからコスト5導魔を1コスト召喚")
        assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === "BS54-065_B"), "導魔神に転醒して合体")
        assert(s.players.p1.field.spirits.length === 2, `転醒時効果でトラッシュのコスト5導魔を召喚 (got ${s.players.p1.field.spirits.length})`)
        assert(s.players.p1.trashCards.includes(T_DOMA_C7), "コスト7導魔は召喚対象外でトラッシュに残る")

        // 合体スピリットのアタック時：ブレイヴコスト0扱い + ライフ1個ボイドで回復（ターン1回）
        s.phase = "attack"
        const host = s.players.p1.field.spirits.find((sp) => sp.braveRefs && sp.braveRefs.length > 0)!
        assert(instBaseCost(host) === 10, `アタック前はホスト5+ブレイヴ5=10 (got ${instBaseCost(host)})`)
        const lifeBefore = s.players.p1.life
        assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "導魔神合体スピリット1回目アタック")
        assert(instBaseCost(host) === 5, `アタック中はブレイヴコスト0扱い→5 (got ${instBaseCost(host)})`)
        assert(s.players.p1.life === lifeBefore - 1, "自分のライフ1個をボイドに置いた")
        assert(!host.isRested, "ライフ1個ボイドで回復した")

        // バトル終了して2回目アタック（ターン1回のため回復しない）
        assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(act(s, "p2", { type: "takeLife" }) === null, "p2ノーブロック")
        const lifeBefore2 = s.players.p1.life
        assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "同ターン2回目アタック")
        assert(s.players.p1.life === lifeBefore2, "ターン1回制限で2回目はライフを払わない")
        assert(host.isRested, "2回目は回復しない")

        // ライフがソウルコア1個だけならボイドに置けないので回復不可
        const sSoul = freshGame(false)
        enableSoulCore(sSoul)
        sSoul.phase = "attack"
        sSoul.players.p1.life = 1
        moveSoulCore(sSoul.players.p1, { zone: "life" }) // ライフの数も1増える
        sSoul.players.p1.life = 1
        assert(sSoul.players.p1.life === 1 && sSoul.players.p1.soulCore?.zone === "life", `前提: ライフは[ソウルコア]1個だけ (got ${sSoul.players.p1.life})`)
        const host2 = putOnField(sSoul, "p1", T_DOMA_C5, 2)
        const brave2 = putOnField(sSoul, "p1", "BS54-065_B", 0)
        attachBrave(sSoul, "p1", host2, brave2, { slot: "left" })
        assert(act(sSoul, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "ライフがソウルコアのみでアタック")
        assert(sSoul.players.p1.life === 1, "ソウルコアはボイドに置けない")
        assert(host2.isRested, "支払えないので回復しない")
    }

    // =========================================================================
    // 3. BS54-066 / BS54-066_B（闘神の創界石 / 闘魔神）＋ F54A-11
    // =========================================================================
    console.log("3-1. BS54-066: F54A-11（青単色・青多色スピリットのドローで相手の手札増加効果を装甲青ごと封じる／バーストは発動可：Q23180・Q23181）")
    {
        const s = freshGame(false)
        putOnField(s, "p1", "BS54-066", 0)
        const monoBlue = putOnField(s, "p1", T_TOSHIN_C3, 1)
        const multiBlue = putOnField(s, "p1", T_WBS_MULTI, 1)
        const redSp = putOnField(s, "p1", T_RED_DRAW, 1)
        putOnField(s, "p2", T_OPP_HAND_WATCH, 1)
        placeBurst(s, "p2", T_OPP_HAND_BURST)

        // 青多色スピリットのドロー：相手の【装甲：青】持ち手札増加誘発は不発（Q23181）、バーストは発動する（Q23180）
        const oppHand0 = s.players.p2.hand.length
        resolveAction(s, "p1", multiBlue, { type: "draw", count: 1 })
        assert(s.players.p2.burst === null, "Q23180: 相手の手札増加後バーストは封じられず発動する")
        assert(s.players.p2.hand.length === oppHand0 + 1, `Q23180/Q23181: バーストの1ドローのみ起き、装甲青スピリットの誘発は不発 (got +${s.players.p2.hand.length - oppHand0})`)

        // 青単色スピリットのドローでも封じる
        const oppHand1 = s.players.p2.hand.length
        resolveAction(s, "p1", monoBlue, { type: "draw", count: 1 })
        assert(s.players.p2.hand.length === oppHand1, "青単色スピリットのドローでも相手の手札増加誘発を封じる")

        // 赤単色スピリットのドローでは封じない
        resolveAction(s, "p1", redSp, { type: "draw", count: 1 })
        assert(s.players.p2.hand.length === oppHand1 + 1, "赤単色スピリットのドローでは封じない")

        // ネクサス（BS54-066 自身）によるドローでも封じない
        const oppHand2 = s.players.p2.hand.length
        const stone = s.players.p1.field.creationStones[0]!
        resolveAction(s, "p1", stone, { type: "draw", count: 1 })
        assert(s.players.p2.hand.length === oppHand2 + 1, "ネクサスのドローでは封じない")
    }

    console.log("3-2. BS54-066 / BS54-066_B: 解封→転醒（WBSへ合体可）→転醒時最高コストスピリット＆アルティメット破壊（重装甲青スキップ:Q23183）→アタック時1ドロー1破棄")
    {
        const s = freshGame(false)
        const stone = putOnField(s, "p1", "BS54-066", 2)
        const wbs = putOnField(s, "p1", T_WBS_MULTI, 1)
        const oppSp3 = putOnField(s, "p2", T_OPP_SP_C3, 1)
        const oppSp6 = putOnField(s, "p2", T_OPP_SP_C6, 1)
        const oppSp8Blue = putOnField(s, "p2", T_OPP_SP_C8_ARMOR_BLUE, 1)
        const oppUlt5 = putOnField(s, "p2", T_OPP_ULT_C5, 1)
        const oppUlt9 = putOnField(s, "p2", T_OPP_ULT_C9, 1)

        s.players.p1.hand = [T_TOSHIN_C3]
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "闘神召喚→解封3個→転醒")
        assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === "BS54-066_B"), "闘魔神に転醒して合体")
        // Q23183: コスト8は【重装甲：青】なのでスキップし、残る最高コストのコスト6スピリットとコスト9アルティメットを破壊
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp8Blue.instanceId), "Q23183: 重装甲青のコスト8は残る")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp6.instanceId), "Q23183: 残る最高コストのコスト6スピリットを破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "コスト3スピリットは残る")
        assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt9.instanceId), "最高コストのコスト9アルティメットを破壊")
        assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt5.instanceId), "コスト5アルティメットは残る")

        // WBS にも合体できる＆合体アタック時1ドロー1破棄
        const s2 = freshGame(false)
        s2.phase = "attack"
        const wbs2 = putOnField(s2, "p1", T_WBS_MULTI, 1)
        const b2 = putOnField(s2, "p1", "BS54-066_B", 0)
        attachBrave(s2, "p1", wbs2, b2, { slot: "left" })
        const deckBefore = s2.players.p1.deck.length
        assert(act(s2, "p1", { type: "attack", instanceId: wbs2.instanceId }) === null, "WBS+闘魔神アタック")
        assert(s2.players.p1.deck.length === deckBefore - 1, "アタック時1ドロー")
        assert(s2.players.p1.trashCards.length === 1, "アタック時1破棄")
        void stone
        void wbs
    }

    // =========================================================================
    // 4. BS54-TX04 / BS54-TX04_B（シーズグローリー / 天醒槍ロンゴ・ミニアス）
    // =========================================================================
    console.log("4-1. BS54-TX04: 軽減6色・フラッシュBP-7000破壊→使用中マジック転醒（合体・対話あり＆なし・Q1319・Q25788・Q28145）")
    {
        // (a) 対話あり：赤シンボル軽減＋合体先選択（選択後にカウント+1：Q28145）＋召喚扱いでない（Q1319）＋6色ブレイヴ（Q25788）
        const s = freshGame(true)
        s.phase = "attack"
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        const host = putOnField(s, "p1", T_HOST_C5, 1) // 赤シンボル1
        putOnField(s, "p1", T_WATCH_SUMMON, 0) // 黄シンボル1（合計軽減2→コスト2）
        const oppSp = putOnField(s, "p2", T_OPP_BP6000, 1)
        s.players.p1.hand = ["BS54-TX04"]
        assert(effectiveCost(s, "p1", getCard("BS54-TX04")) === 2, `軽減シンボルが赤でも軽減されコスト2 (got ${effectiveCost(s, "p1", getCard("BS54-TX04"))})`)

        const handAfterCast = 0
        if (s.battle === null) s.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        { const er = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }); assert(er === null, `シーズグローリー使用 (${er})`) }
        // 転醒の選択待ちが出る
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("シーズグローリー")) === true, "転醒選択待ちが出る")
        const rbOpt = s.pendingChoice!.options!.find((o) => o.includes("シーズグローリー"))!
        assert(act(s, "p1", { type: "resolveChoice", option: rbOpt }) === null, "転醒を選択")
        // Q28145: 合体先を選ぶ前の時点ではまだカウント+1されていない
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "合体先選択待ちが出る")
        assert(countOf(s, "p1") === 0, "Q28145: 合体かスピリット状態かを選ぶ前はまだカウント+1されない")
        // CPU 合法手チェック
        const legal = enumerateLegalMoves(s, "p1")
        assert(legal.length >= 2, `CPU合法手に合体先とスピリット状態がある (got ${legal.length})`)
        assert(act(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "コスト5スピリットへ合体")
        drainChoices(s)

        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "BP6000相手スピリットが破壊された")
        assert(countOf(s, "p1") === 1, "転醒完了後にカウント+1")
        const txBrave = s.players.p1.field.combinedBraves.find((b) => b.cardId === "BS54-TX04_B")!
        assert(txBrave !== undefined, "天醒槍ロンゴ・ミニアスが合体状態でフィールドに出た")
        assert(!s.players.p1.trashCards.includes("BS54-TX04"), "転醒したマジックはトラッシュに置かれない")
        assert(s.players.p1.hand.length === handAfterCast, "Q1319: ブレイヴ召喚ではないので召喚監視は反応しない")
        // Q25788: フィールドで転醒後の間は6色ブレイヴ
        assert(instColors(txBrave).length === 6, `Q25788: フィールドのB面は6色 (got ${JSON.stringify(instColors(txBrave))})`)
        // BS54-TX04_B-e2: 合体中Lv+1（コア1個だがLv2扱い）
        refreshLevelAsOverrides(s)
        assert(currentLevel(host).level === 2, `BS54-TX04_B-e2: 合体中Lv+1でLv2扱い (got ${currentLevel(host).level})`)
        // BS54-TX04_B-e3: カウント1では神シンボル追加なし（赤1+ブレイヴ神1=2）、カウント3以上で神シンボル追加（3）
        assert(instanceSymbolMarks(host).filter((sym) => sym === "god").length === 1, `カウント1ではブレイヴ本体の神シンボル1つのみ (got ${JSON.stringify(instanceSymbolMarks(host))})`)
        addCount(s, "p1", 2) // 合計カウント3
        refreshLevelAsOverrides(s)
        assert(instanceSymbolMarks(host).filter((sym) => sym === "god").length === 2, `カウント3以上で神シンボル+1 (got ${JSON.stringify(instanceSymbolMarks(host))})`)

        // (b) 相手アルティメット破壊でも転醒できる（非対話）
        const sUlt = freshGame(false)
        sUlt.phase = "attack"
        sUlt.isFlashTiming = true
        sUlt.priorityPlayer = "p1"
        putOnField(sUlt, "p2", T_OPP_ULT_C5, 1) // BP7000 → BP-7000で破壊
        sUlt.players.p1.hand = ["BS54-TX04"]
        if (sUlt.battle === null) sUlt.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        assert(act(sUlt, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "アルティメット破壊で非対話スピリット状態転醒")
        assert(sUlt.players.p2.field.ultimates.length === 0, "相手アルティメットが破壊された")
        assert(sUlt.players.p1.field.spirits.some((x) => x.cardId === "BS54-TX04_B"), "スピリット状態で転醒した")
        assert(countOf(sUlt, "p1") === 1, "カウント+1")

        // (c) BP8000（破壊できない）やカウント6（超過）では転醒できない
        const sNoKill = freshGame(false)
        sNoKill.phase = "attack"
        sNoKill.isFlashTiming = true
        sNoKill.priorityPlayer = "p1"
        const opp8k = putOnField(sNoKill, "p2", T_OPP_BP8000, 1)
        sNoKill.players.p1.hand = ["BS54-TX04"]
        if (sNoKill.battle === null) sNoKill.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        assert(act(sNoKill, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BP8000相手に使用")
        assert(sNoKill.players.p2.field.spirits.some((x) => x.instanceId === opp8k.instanceId), "BP8000は破壊されない")
        assert(sNoKill.players.p1.trashCards.includes("BS54-TX04"), "破壊できなかったのでトラッシュへ（転醒なし）")
        assert(countOf(sNoKill, "p1") === 0, "カウントは増えない")
        // Q25788: トラッシュの BS54-TX04 は黄1色のマジック
        const trashCard = getCard(sNoKill.players.p1.trashCards[0]!)
        assert(trashCard.type === "magic" && trashCard.colors.length === 1 && trashCard.colors[0] === "yellow", "Q25788: トラッシュでは黄1色のマジック")
    }

    console.log("4-2. BS54-TX04: スピリット状態のコア選択（対話あり）＆ Q25789（スピリット/リザーブにコアが無ければ消滅・カウント+0・転醒時＆消滅時不発）")
    {
        // (a) 対話あり：合体不可スピリット1体＋リザーブ有り → スピリット状態でコア取り元を選択できる
        const s = freshGame(true)
        s.phase = "attack"
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        const sp = putOnField(s, "p1", T_HOST_C4, 2) // コスト4なので合体不可、コア2個あり
        putOnField(s, "p2", T_OPP_BP6000, 1)
        s.players.p1.hand = ["BS54-TX04"]
        if (s.battle === null) s.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        { const er = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }); assert(er === null, `シーズグローリー使用 (${er})`) }
        const rbOpt = s.pendingChoice!.options!.find((o) => o.includes("シーズグローリー"))!
        assert(act(s, "p1", { type: "resolveChoice", option: rbOpt }) === null, "転醒を選択")
        // リザーブとスピリットの2択が出る
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, "スピリット状態のコア取り元選択が出る")
        const spOpt = s.pendingChoice!.options!.find((o) => o.includes(getCard(T_HOST_C4).name))!
        assert(act(s, "p1", { type: "resolveChoice", option: spOpt }) === null, "スピリットからコア1個を置く")
        drainChoices(s)
        assert(sp.cores === 1, `スピリットからコア1個が移動 (got ${sp.cores})`)
        const txSp = s.players.p1.field.spirits.find((x) => x.cardId === "BS54-TX04_B")
        assert(txSp !== undefined && txSp.cores === 1, "コア1個が置かれてスピリット状態で転醒完了")
        assert(countOf(s, "p1") === 1, "カウント+1")

        // (b) Q25789: 自分のスピリット0体＆リザーブ0個（ネクサスにだけコアがある）→ コアを置けず消滅
        const sEmpty = freshGame(false)
        sEmpty.phase = "attack"
        sEmpty.isFlashTiming = true
        sEmpty.priorityPlayer = "p1"
        const nx = putOnField(sEmpty, "p1", T_NEXUS_PLAIN, 4) // ネクサスにコア4個（使用コスト4をここから払える）
        putOnField(sEmpty, "p1", T_WATCH_VANISH, 0) // 消滅監視ネクサス
        sEmpty.players.p1.reserve = 0
        putOnField(sEmpty, "p2", T_OPP_BP6000, 1)
        sEmpty.players.p1.hand = ["BS54-TX04"]
        const handBefore = 0
        if (sEmpty.battle === null) sEmpty.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        assert(act(sEmpty, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: nx.instanceId, count: effectiveCost(sEmpty, "p1", getCard("BS54-TX04")) }] }) === null, "ネクサスからコストを払って使用→スピリット0・リザーブ0で転醒")
        assert(sEmpty.players.p1.field.spirits.length === 0, "Q25789: 置けるコアが無く消滅して場に残らない")
        assert(sEmpty.players.p1.trashCards.includes("BS54-TX04"), "Q25789: トラッシュに置かれた")
        assert(countOf(sEmpty, "p1") === 0, "Q25789: カウントは増えない")
        assert(sEmpty.players.p1.hand.length === handBefore, "Q25789: スピリット消滅時効果は発揮しない")
        assert(!JSON.stringify(sEmpty.timedEffects ?? []).includes("lifeGuard"), "Q25789: 転醒時効果（lifeGuard）も発揮しない")
        void nx
    }

    console.log("4-3. BS54-TX04_B: Q25790（発揮前のアタック減少は数えず、発揮後のアタックで合計1まで／効果ダメージは止めない）")
    {
        const s = freshGame(false)
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        s.players.p1.life = 5
        const opp1 = putOnField(s, "p2", T_OPP_2SYM, 1) // 2シンボル
        const opp2 = putOnField(s, "p2", T_OPP_2SYM, 1)
        const opp3 = putOnField(s, "p2", T_OPP_2SYM, 1)
        putOnField(s, "p2", T_OPP_BP6000, 1)

        // 1回目アタック（BS54-TX04_B 発揮前）でライフが2減る（5→3）
        assert(act(s, "p2", { type: "attack", instanceId: opp1.instanceId }) === null, "相手1回目アタック")
        assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(act(s, "p1", { type: "takeLife" }) === null, "p1ノーブロック")
        assert(s.players.p1.life === 3, `発揮前のアタックで5→3 (got ${s.players.p1.life})`)

        // 2回目アタックのフラッシュで p1 がシーズグローリーを使用→転醒→lifeGuard 発揮
        assert(act(s, "p2", { type: "attack", instanceId: opp2.instanceId }) === null, "相手2回目アタック")
        s.players.p1.hand = ["BS54-TX04"]
        if (s.battle === null) s.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュでシーズグローリー使用→転醒")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS54-TX04_B"), "天醒槍ロンゴ・ミニアスに転醒")
        assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(act(s, "p1", { type: "takeLife" }) === null, "p1ノーブロック")
        // Q25790: 発揮前の減少は数えないので、2シンボルアタックだが1だけ減る（3→2）
        assert(s.players.p1.life === 2, `Q25790: 発揮後の2回目アタックは1しか減らない (got ${s.players.p1.life})`)

        // 3回目アタックでは既に発揮後1減っているので0しか減らない（2→2）
        assert(act(s, "p2", { type: "attack", instanceId: opp3.instanceId }) === null, "相手3回目アタック")
        assert(act(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(act(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(act(s, "p1", { type: "takeLife" }) === null, "p1ノーブロック")
        assert(s.players.p1.life === 2, `Q25790: 3回目アタックではもう減らない (got ${s.players.p1.life})`)

        // 効果によるライフ減少（lifeCrush）は止めない
        resolveAction(s, "p2", opp3, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.life === 1, `効果ダメージは止めない (got ${s.players.p1.life})`)
    }

    console.log("4-4. BS54-TX04: Q25791（相手ターンに相手が「場に残る」「手札に戻る」で破壊を免れたら転醒できない）")
    {
        // (a) フィールドに残る
        const s1 = freshGame(false)
        s1.turnPlayer = "p2"
        s1.priorityPlayer = "p2"
        s1.phase = "attack"
        const oppRem = putOnField(s1, "p2", T_OPP_REMAIN, 1)
        s1.players.p1.hand = ["BS54-TX04"]
        const atks1 = putOnField(s1, "p2", VANILLA, 1)
        assert(act(s1, "p2", { type: "attack", instanceId: atks1.instanceId }) === null, "相手がアタックして、こちらのフラッシュ")
        assert(act(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手ターンにシーズグローリー使用（相手が場に残る）")
        assert(s1.players.p2.field.spirits.some((x) => x.instanceId === oppRem.instanceId), "相手スピリットは場に残った")
        assert(!s1.players.p1.field.spirits.some((x) => x.cardId === "BS54-TX04_B"), "Q25791: 場に残られたので転醒できない")
        assert(s1.players.p1.trashCards.includes("BS54-TX04"), "Q25791: トラッシュへ置かれた")
        assert(countOf(s1, "p1") === 0, "カウントは増えない")

        // (b) 手札に戻る
        const s2 = freshGame(false)
        s2.turnPlayer = "p2"
        s2.priorityPlayer = "p2"
        s2.phase = "attack"
        putOnField(s2, "p2", T_OPP_TOHAND, 1)
        s2.players.p1.hand = ["BS54-TX04"]
        const atks2 = putOnField(s2, "p2", VANILLA, 1)
        assert(act(s2, "p2", { type: "attack", instanceId: atks2.instanceId }) === null, "相手がアタックして、こちらのフラッシュ")
        assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手ターンにシーズグローリー使用（相手が手札に戻る）")
        assert(s2.players.p2.hand.includes(T_OPP_TOHAND), "相手スピリットは手札に戻った")
        assert(!s2.players.p1.field.spirits.some((x) => x.cardId === "BS54-TX04_B"), "Q25791: 手札に戻られたので転醒できない")
        assert(s2.players.p1.trashCards.includes("BS54-TX04"), "Q25791: トラッシュへ置かれた")
        assert(countOf(s2, "p1") === 0, "カウントは増えない")
    }

    console.log("4-5. BS54-TX04: Q25792（トラッシュで効果だけ発揮は転醒不可／トラッシュから「使用」は転醒可）")
    {
        // (a) トラッシュで効果だけ発揮（magicsInUse に載らない）→ 転醒できない
        const s1 = freshGame(false)
        s1.phase = "attack"
        s1.players.p1.trashCards = ["BS54-TX04"]
        const opp1 = putOnField(s1, "p2", T_OPP_BP6000, 1)
        const txMagicEffect = getCard("BS54-TX04").effects.find((e) => e.kind === "magic")!
        assert(txMagicEffect.kind === "magic", "magic効果取得")
        resolveAction(s1, "p1", null, txMagicEffect.action, undefined, ["yellow"], "magic", undefined, undefined, "BS54-TX04")
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "効果自体は発揮して相手を破壊")
        assert(s1.players.p1.trashCards.includes("BS54-TX04"), "Q25792: 効果だけ発揮では転醒できずトラッシュに残る")
        assert(countOf(s1, "p1") === 0, "カウントは増えない")

        // (b) トラッシュから「使用」（moveCards from:"trash" dest:"cast"）→ 転醒できる
        const s2 = freshGame(false)
        s2.phase = "attack"
        s2.players.p1.trashCards = ["BS54-TX04"]
        const caster = putOnField(s2, "p1", T_CAST_TRASH, 1)
        const opp2 = putOnField(s2, "p2", T_OPP_BP6000, 1)
        resolveAction(s2, "p1", caster, {
            type: "moveCards",
            from: "trash",
            dest: "cast",
            count: 1,
            pay: "cost",
            pick: { cardType: "magic", color: "yellow" },
        })
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "トラッシュから使用して相手を破壊")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === "BS54-TX04_B"), "Q25792: トラッシュから使用したときは転醒できる")
        assert(!s2.players.p1.trashCards.includes("BS54-TX04"), "トラッシュから場へ裏返った")
        assert(countOf(s2, "p1") === 1, "カウント+1")
        assert(s2.magicsInUse === undefined, "使用中のまま残らない")

        // (c) 本物の BS08-X33 のアタック時（対話あり）：使う → 壊す → 転醒を選ぶ。断ればトラッシュへ戻る
        for (const flips of [true, false]) {
            const s3 = freshGame(true)
            s3.phase = "attack"
            s3.players.p1.trashCards = ["BS54-TX04"]
            const mika = putOnField(s3, "p1", "BS08-X33", 8)
            const opp3 = putOnField(s3, "p2", T_OPP_BP6000, 1)
            assert(act(s3, "p1", { type: "attack", instanceId: mika.instanceId }) === null, "BS08-X33 でアタック")
            let offered = false
            drainChoices(s3, (pc) => {
                const opt = pc.options?.find((o) => (flips ? o.includes("シーズグローリー") && !o.includes("しない") : o === "転醒しない"))
                if (pc.options?.includes("転醒しない") && opt !== undefined) {
                    offered = true
                    return { option: opt }
                }
                return null
            })
            const label = flips ? "転醒する" : "転醒しない"
            assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), `BS08-X33(${label}): 相手を破壊した`)
            assert(offered, `BS08-X33(${label}): 転醒の選択が出る（Q25792）`)
            const onField = [...s3.players.p1.field.spirits, ...s3.players.p1.field.combinedBraves].some((x) => x.cardId === "BS54-TX04_B")
            assert(onField === flips && s3.players.p1.trashCards.includes("BS54-TX04") === !flips, `BS08-X33(${label}): ${flips ? "場に出る" : "トラッシュに戻る"}`)
            assert(s3.magicsInUse === undefined, `BS08-X33(${label}): 使用中のまま残らない`)
        }
    }

    // 未使用 import 警告防止
    void handleAction
    void runTurnStart
    void takeLifeAndResolve
    void effectiveBp
    void ((): PlayerId => "p1")
    void ((): CardInstance | null => null)

    console.log("パート2458 すべて合格 ✅")
} finally {
    for (const c of tempCards) CARD_DB.delete(c.cardId)
}
