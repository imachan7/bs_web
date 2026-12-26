// smoke パート1980（CB02 u01：【進化】【超進化】＋反応カード33枚。部品 FC2-1a。docs/design/CB02_PARTS.md・CB02_PLAN.md・CB02_QA.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, Color, PaySource } from "../../server/src/type"
import { isReturnWaiting } from "../../shared/rules/waiting"
import { effectiveBp, instColors, symbolUnitsForInstance, currentLevel } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { destroySpirit } from "../../server/src/logic/removal"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const FLASH_MAGIC = "BS01-118" // フレイムダンス（赤・フラッシュマジック）
const ACCEL_SP = "BS37-004" // スピノスレッガー（【アクセル】持ちスピリット）

// テスト用の完全体・究極体スピリット（u01には完全体等が含まれないため仮登録する）
const DUMMY_PERFECT_RED = "ZTEST1980-PERF-RED"
const DUMMY_PERFECT_PUR = "ZTEST1980-PERF-PUR"
const DUMMY_PERFECT_GRN = "ZTEST1980-PERF-GRN"
const DUMMY_PERFECT_WHT = "ZTEST1980-PERF-WHT"
const DUMMY_PERFECT_YEL = "ZTEST1980-PERF-YEL" // 名前：エンジェウーモン（CB02-042 兼用）
const DUMMY_PERFECT_BLU = "ZTEST1980-PERF-BLU"
const DUMMY_PERFECT_BEAST = "ZTEST1980-PERF-BEAST" // 完全体＋巨獣（CB02-055 Lv2用）
const DUMMY_ULT_RED = "ZTEST1980-ULT-RED" // 究極体・煌臨持ち（CB02-006用）
const DUMMY_COST5_SP = "ZTEST1980-COST5-SP" // コスト5完全体スピリット（CB02-055 Lv1用）
const DUMMY_VANISH_WATCHER = "ZTEST1980-VANISH-NEX"
const DUMMY_ATTACK_WATCHER = "ZTEST1980-ATK-NEX"

function mkDummySpirit(cardId: string, name: string, color: Color, cost: number, family: string[], bp = 6000): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: [color],
        family,
        levels: [{ level: 1, cores: 1, bp }, { level: 2, cores: 3, bp: bp + 3000 }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
}

const DUMMY_CARDS: CardData[] = [
    {
        cardId: DUMMY_PERFECT_RED,
        name: "テスト完全体赤",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: ["red"],
        family: ["完全体", "空牙"],
        levels: [{ level: 1, cores: 1, bp: 6000 }, { level: 2, cores: 3, bp: 9000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1･Lv2『このスピリットの召喚時』\n自分はデッキから1枚ドローする。",
        effects: [
            {
                id: "ZTEST1980-PERF-RED-e1",
                kind: "triggered",
                trigger: "onSummon",
                levels: [1, 2],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    mkDummySpirit(DUMMY_PERFECT_PUR, "テスト完全体紫", "purple", 6, ["完全体", "呪鬼"]),
    mkDummySpirit(DUMMY_PERFECT_GRN, "テスト完全体緑", "green", 6, ["完全体", "殻人"]),
    mkDummySpirit(DUMMY_PERFECT_WHT, "テスト完全体白", "white", 6, ["完全体", "武装"]),
    mkDummySpirit(DUMMY_PERFECT_YEL, "エンジェウーモン", "yellow", 6, ["完全体", "天霊"]),
    mkDummySpirit(DUMMY_PERFECT_BLU, "テスト完全体青", "blue", 6, ["完全体", "戦獣"]),
    mkDummySpirit(DUMMY_PERFECT_BEAST, "テスト完全体巨獣", "green", 7, ["完全体", "巨獣"]),
    {
        ...mkDummySpirit(DUMMY_ULT_RED, "テスト究極体赤", "red", 8, ["究極体", "古竜"], 12000),
        effect: "《煌臨：コスト6以上》『お互いのアタックステップ』",
        effects: [
            {
                id: "ZTEST1980-ULT-RED-e1",
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 6 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ],
    },
    mkDummySpirit(DUMMY_COST5_SP, "テストコスト5完全体", "red", 5, ["完全体", "地竜"], 5000),
    {
        cardId: DUMMY_VANISH_WATCHER,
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
        effect: "Lv1\nスピリットが消滅したとき、自分はデッキから1枚ドローする。",
        effects: [
            {
                id: "ZTEST1980-VANISH-NEX-e1",
                kind: "fieldEvent",
                event: "anySpiritVanished",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: DUMMY_ATTACK_WATCHER,
        name: "テストアタック監視ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1\n自分のスピリットがアタックしたとき、ボイドからコア1個を自分のリザーブに置く。",
        effects: [
            {
                id: "ZTEST1980-ATK-NEX-e1",
                kind: "fieldEvent",
                event: "anySpiritAttacked",
                turn: "own",
                subjectSide: "own",
                levels: [1],
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    },
]

for (const c of DUMMY_CARDS) CARD_DB.set(c.cardId, c)

function game(turnPlayer: PlayerId, phase: "main" | "attack", interactive = false): GameState {
    const s = createGame("part1980", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 4
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.burst = null
        p.burstSet = false
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "nexus" ? f.nexuses : type === "ultimate" ? f.ultimates : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(s: GameState, pid: PlayerId, action: Parameters<typeof act>[2]): void {
    const err = act(s, pid, action)
    assert(err === null || err === undefined, `${action.type} が受理される${err ? `（${err}）` : ""}`)
}

function pickOpt(s: GameState, pid: PlayerId, pred: (o: string) => boolean, desc: string, paySources?: PaySource[]): void {
    assert(s.pendingChoice !== null, `${desc}: pendingChoice が立っている`)
    const opts = s.pendingChoice!.options ?? []
    const opt = opts.find(pred)
    assert(opt !== undefined, `${desc}: 選択肢が見つかる（候補: ${opts.join(" / ")}）`)
    ok(s, pid, { type: "resolveChoice", option: opt!, ...(paySources !== undefined ? { paySources } : {}) })
}

try {
    // =========================================================================
    // 1. 【進化】CB02-001 アグモン：Q12926（戻す待機で場に留まる）・Q1120/Q1123（全コア移動→消滅誘発しつつ手札へ戻る）
    // =========================================================================
    {
        const s = game("p1", "main", true)
        s.players.p1.reserve = 0 // リザーブ0：アグモン上のコア3個すべてをバードラモンへ移して消滅させる
        const agumon = put(s, "p1", "CB02-001", 3) // Lv2（3コア）
        put(s, "p1", DUMMY_VANISH_WATCHER, 0)
        s.players.p1.hand = ["CB02-003"] // 赤の成熟期

        ok(s, "p1", { type: "nextPhase" }) // メイン→アタックステップ開始時
        // 【進化】の pay 確認
        assert(s.pendingChoice !== null, "【進化】：発動確認が出る")
        pickOpt(s, "p1", (o) => o === "発動する", "【進化】承諾")
        // 手札から召喚するカードを選ぶ（1枚でも対話時はカード選択が出る場合あり）
        if (s.pendingChoice?.kind === "card") {
            ok(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        }
        // Q12926：召喚の置くコア選択待ちの時点で、アグモンは戻す待機としてまだ場にいる
        assert(s.pendingChoice !== null && s.pendingChoice.effectCostPay !== undefined, "【進化】：置くコアの選択待ちが立つ")
        assert(s.players.p1.field.spirits.includes(agumon), "Q12926：召喚完了までアグモンは場に留まる")
        assert(isReturnWaiting(agumon), "Q12926：アグモンは戻す待機状態")
        assert(agumon.cores === 3, "Q12926：アグモン上のコア3個をそのまま使える")

        // アグモンから3個すべてをバードラモンへ置く（アグモンのコアが0になる）
        pickOpt(s, "p1", (o) => o.includes("コア3個"), "アグモンから3個すべて移動", [{ instanceId: agumon.instanceId, count: 3 }])

        assert(s.pendingChoice === null, "【進化】完了後は選択待ちなし")
        assert(!s.players.p1.field.spirits.includes(agumon), "アグモンは場から離れた")
        assert(s.players.p1.hand.includes("CB02-001"), "Q1120/Q1123：0コアで消滅してもトラッシュではなく手札へ戻る")
        assert(!s.players.p1.trashCards.includes("CB02-001"), "Q1120/Q1123：トラッシュには行かない")
        const birdra = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-003")
        assert(birdra !== undefined && birdra.cores === 3, "バードラモンが3コアで召喚された")
        assert(birdra!.summonedBy === "shinka", "summonedBy が shinka として記録された")
        // 決まったこと #1：0コアで消滅したとき、消滅時誘発（DUMMY_VANISH_WATCHER の1ドロー）も発揮している
        assert(s.players.p1.hand.length === 2, `決まったこと#1：アグモン戻し(1)＋消滅誘発1ドロー(1)＝手札2枚（実測: ${s.players.p1.hand.length}）`)
    }

    // =========================================================================
    // 2. 【進化】辞退できる・手札に対象が無いときは確認が出ない
    // =========================================================================
    {
        // 辞退
        const s = game("p1", "main", true)
        const agumon = put(s, "p1", "CB02-001", 3)
        s.players.p1.hand = ["CB02-003"]
        ok(s, "p1", { type: "nextPhase" })
        assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("発動する") === true, "【進化】辞退テスト：確認が出る")
        ok(s, "p1", { type: "resolveChoice" }) // 辞退
        assert(s.pendingChoice === null, "【進化】辞退後に選択待ちなし")
        assert(s.players.p1.field.spirits.includes(agumon), "辞退時はアグモンが場に残る")
        assert(s.players.p1.hand.includes("CB02-003"), "辞退時は手札が減らない")

        // 対象なし→確認なし
        const s2 = game("p1", "main", true)
        put(s2, "p1", "CB02-001", 3)
        s2.players.p1.hand = [VAN] // 成熟期でない赤スピリット
        ok(s2, "p1", { type: "nextPhase" })
        assert(s2.pendingChoice === null, "手札に対象が無いときは【進化】の確認を出さない")
    }

    // =========================================================================
    // 3. 【超進化】CB02-003 バードラモン：Q1124（先【超進化】→自身の残りアタック時不発、ネクサス誘発は残る）＋Q1126（召喚時発火）＋Q1125（アタック中スピリット無しでバトル継続＆フラッシュ可）
    // =========================================================================
    {
        const s = game("p1", "attack", true)
        const birdra = put(s, "p1", "CB02-003", 2) // Lv2（超進化＋Lv2アタック時1ドロー）
        put(s, "p1", DUMMY_ATTACK_WATCHER, 0) // 他カードのアタック時誘発（決まったこと #2）
        s.players.p1.hand = [DUMMY_PERFECT_RED, FLASH_MAGIC]
        s.players.p1.reserve = 10
        const reserveBefore = s.players.p1.reserve

        ok(s, "p1", { type: "attack", instanceId: birdra.instanceId })
        // 順序選択：バードラモン【超進化】、バードラモン（1ドロー）、テストアタック監視ネクサス
        assert(s.pendingChoice !== null, "Q1124：アタック時の解決順選択が出る")
        pickOpt(s, "p1", (o) => o.includes("超進化"), "Q1124：【超進化】を先に選ぶ")
        // pay 承諾
        pickOpt(s, "p1", (o) => o === "発動する", "【超進化】承諾")
        if (s.pendingChoice?.kind === "card") ok(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        // 置くコア選択（リザーブから1個）
        pickOpt(s, "p1", (o) => o.includes("コア1個"), "リザーブから1個置く", [])
        // 残りの解決順があれば進める（テストアタック監視ネクサス）
        while (s.pendingChoice !== null) {
            const pc = s.pendingChoice
            const opts = pc.options ?? []
            if (opts.length > 0) ok(s, pc.pid, { type: "resolveChoice", option: opts[0]! })
            else break
        }

        // 検証：
        assert(!s.players.p1.field.spirits.includes(birdra), "バードラモンは手札へ戻った")
        assert(s.players.p1.hand.includes("CB02-003"), "バードラモンが手札にある")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_RED), "テスト完全体赤が召喚された")
        // - Q1126：召喚時1ドローが発揮し、Q1124：バードラモン自身のLv2アタック時1ドローは不発！
        //   手札内訳：FLASH_MAGIC(1) + 戻ったCB02-003(1) + 召喚時ドロー(1) = 3枚（Lv2ドローが出ていたら4枚になる）
        assert(s.players.p1.hand.length === 3, `Q1124/Q1126：召喚時1ドローのみ発揮しバードラモンの残りアタック時は不発（手札3枚期待、実測: ${s.players.p1.hand.length}）`)
        // - 決まったこと #2：ネクサスの anySpiritAttacked（ボイド→リザーブ1コア）は残って発揮している
        //   reserveBefore(10) - 召喚コア(1) + バードラモンから戻ったコア(2) + ネクサス(+1) = 12
        assert(s.players.p1.reserve === reserveBefore - 1 + 2 + 1, `決まったこと#2：ネクサスのアタック時誘発は残る（リザーブ期待${reserveBefore + 2}、実測: ${s.players.p1.reserve}）`)
        // - Q1125：アタック中のスピリット不在でもバトルは続き、フラッシュタイミングが使える
        assert(s.battle !== null, "Q1125：バトルが継続している")
        assert(s.isFlashTiming, "Q1125：フラッシュタイミングに入っている")
        // 防御側パス→攻撃側がフラッシュマジック使用可能
        ok(s, "p2", { type: "pass" })
        const flashIdx = s.players.p1.hand.indexOf(FLASH_MAGIC)
        assert(flashIdx >= 0, "フラッシュマジックが手札にある")
        ok(s, "p1", { type: "castMagic", handIndex: flashIdx, timing: "flash" })
        if (s.pendingChoice !== null) {
            ok(s, "p1", { type: "resolveChoice", paySources: [] })
        }
        assert(s.players.p1.trashCards.includes(FLASH_MAGIC), "Q1125：アタック中スピリット不在のフラッシュタイミングでマジックを使用できた")
    }

    // =========================================================================
    // 4. 【超進化】Q1124（他アタック時を先に解決→続けて【超進化】を解決すれば両方発揮する）
    // =========================================================================
    {
        const s = game("p1", "attack", true)
        const birdra = put(s, "p1", "CB02-003", 2) // Lv2
        s.players.p1.hand = [DUMMY_PERFECT_RED]
        s.players.p1.reserve = 10

        ok(s, "p1", { type: "attack", instanceId: birdra.instanceId })
        // 先にバードラモン（1ドロー）を選ぶ
        pickOpt(s, "p1", (o) => o.includes("バードラモン") && !o.includes("超進化"), "Q1124：先にLv2アタック時ドローを選ぶ")
        // 続いて【超進化】を承諾
        pickOpt(s, "p1", (o) => o === "発動する", "【超進化】承諾")
        if (s.pendingChoice?.kind === "card") ok(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        pickOpt(s, "p1", (o) => o.includes("コア1個"), "リザーブから1個置く", [])

        // 手札内訳：Lv2ドロー(1) + 戻ったCB02-003(1) + 召喚時ドロー(1) = 3枚
        assert(s.players.p1.hand.length === 3, `Q1124：先にLv2ドロー→後に超進化なら両方発揮（手札3枚期待、実測: ${s.players.p1.hand.length}）`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_RED), "テスト完全体赤が召喚された")
    }

    // =========================================================================
    // 5. 【超進化】辞退・対象なし時は確認が出ない
    // =========================================================================
    {
        // 辞退
        const s = game("p1", "attack", true)
        const birdra = put(s, "p1", "CB02-003", 1) // Lv1（超進化のみ）
        s.players.p1.hand = [DUMMY_PERFECT_RED]
        ok(s, "p1", { type: "attack", instanceId: birdra.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("発動する") === true, "【超進化】辞退テスト：確認が出る")
        ok(s, "p1", { type: "resolveChoice" }) // 辞退
        assert(s.pendingChoice === null, "【超進化】辞退後は選択待ちなし")
        assert(s.players.p1.field.spirits.includes(birdra), "辞退時はバードラモンが場に残る")

        // 対象なし→確認なし
        const s2 = game("p1", "attack", true)
        const birdra2 = put(s2, "p1", "CB02-003", 1)
        s2.players.p1.hand = [VAN] // 完全体でない赤スピリット
        ok(s2, "p1", { type: "attack", instanceId: birdra2.instanceId })
        assert(s2.pendingChoice === null, "手札に対象が無いときは【超進化】の確認を出さない")
    }

    // =========================================================================
    // 6. 赤6枚（001・002・004・005・006）の全効果網羅（003は3〜5で網羅済み）
    // =========================================================================
    // 6a. CB02-001 アグモン e1（2枚オープン：成熟期/完全体1枚。場にガブモンがいれば2枚。残りは破棄）
    {
        // ガブモンあり→2枚回収
        const s = game("p1", "main", false)
        put(s, "p1", "CB02-011", 1) // 場にガブモン
        s.players.p1.hand = ["CB02-001"]
        s.players.p1.reserve = 10
        s.players.p1.deck = ["CB02-003", DUMMY_PERFECT_RED, VAN, VAN]
        ok(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes("CB02-003") && s.players.p1.hand.includes(DUMMY_PERFECT_RED), "CB02-001-e1：場にガブモンがいれば成熟期/完全体を2枚加える")

        // ガブモンなし→1枚回収・残り破棄
        const s2 = game("p1", "main", false)
        s2.players.p1.hand = ["CB02-001"]
        s2.players.p1.reserve = 10
        s2.players.p1.deck = ["CB02-003", DUMMY_PERFECT_RED, VAN, VAN]
        ok(s2, "p1", { type: "summon", handIndex: 0 })
        assert(s2.players.p1.hand.length === 1, `CB02-001-e1：ガブモンが無ければ1枚のみ加える（実測hand: ${JSON.stringify(s2.players.p1.hand)}）`)
        assert(s2.players.p1.trashCards.length === 1, `CB02-001-e1：残ったカードは破棄する（実測trash: ${JSON.stringify(s2.players.p1.trashCards)}）`)
    }
    // 6b. CB02-002 ピヨモン e1（召喚時相手ネクサス1つ破壊）＋ e2（【進化：赤】）
    {
        const s = game("p1", "main", false)
        const oppNex = put(s, "p2", "CB02-062", 0)
        s.players.p1.hand = ["CB02-002", "CB02-003"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2で召喚→相手ネクサス破壊
        assert(!s.players.p2.field.nexuses.includes(oppNex), "CB02-002-e1：召喚時に相手のネクサス1つを破壊")
        ok(s, "p1", { type: "nextPhase" }) // アタックステップ開始時【進化：赤】
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-003"), "CB02-002-e2：ピヨモン【進化：赤】でバードラモン召喚")
        assert(s.players.p1.hand.includes("CB02-002"), "CB02-002-e2：ピヨモンは手札へ戻る")
    }
    // 6c. CB02-004 グレイモン e1（アタック時BP5000以下破壊→そうしたとき1ドロー）＋ e2（【超進化：赤】）
    {
        const s = game("p1", "attack", false)
        const grey = put(s, "p1", "CB02-004", 3) // Lv2
        const oppWeak = put(s, "p2", VAN, 1) // BP1000
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: grey.instanceId })
        assert(!s.players.p2.field.spirits.includes(oppWeak), "CB02-004-e1：BP5000以下の相手スピリットを破壊")
        assert(s.players.p1.hand.length === 1, `CB02-004-e1：破壊したので1ドロー（実測: ${s.players.p1.hand.length}）`)

        // e2 【超進化：赤】
        const s2 = game("p1", "attack", false)
        const grey2 = put(s2, "p1", "CB02-004", 3)
        s2.players.p1.hand = [DUMMY_PERFECT_RED]
        ok(s2, "p1", { type: "attack", instanceId: grey2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_RED), "CB02-004-e2：グレイモン【超進化：赤】")
    }
    // 6d. CB02-005 メラモン e1（召喚時BP7000以下破壊）＋ e2（色・シンボル紫扱い）＋ e3（【超進化：赤/紫】）
    {
        const s = game("p1", "main", false)
        const oppWeak = put(s, "p2", VAN, 1) // BP1000
        s.players.p1.hand = ["CB02-005"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        assert(!s.players.p2.field.spirits.includes(oppWeak), "CB02-005-e1：召喚時BP7000以下破壊")
        const mera = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-005")!
        const cols = instColors(mera)
        const symUnits = symbolUnitsForInstance(mera).flat()
        assert(cols.includes("red") && cols.includes("purple"), "CB02-005-e2：赤かつ紫としても扱う")
        assert(symUnits.includes("red") && symUnits.includes("purple"), "CB02-005-e2：シンボルも紫としても扱う")

        // e3 【超進化：赤/紫】（紫の完全体で超進化）
        s.phase = "attack"
        s.players.p1.hand = [DUMMY_PERFECT_PUR]
        ok(s, "p1", { type: "attack", instanceId: mera.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_PUR), "CB02-005-e3：メラモン【超進化：赤/紫】で紫完全体召喚")
    }
    // 6e. CB02-006 レオモン e1（アタック時BP10000以下破壊＋任意条件無視煌臨）＋ e2（【超進化：赤】）
    {
        // e1：破壊→究極体煌臨（発動）
        const s = game("p1", "attack", true)
        const leo = put(s, "p1", "CB02-006", 1)
        const oppTarget = put(s, "p2", DUMMY_COST5_SP, 1) // BP5000 <= 10000
        s.players.p1.hand = [DUMMY_ULT_RED]
        s.players.p1.soulCore = { zone: "reserve" }
        ok(s, "p1", { type: "attack", instanceId: leo.instanceId })
        assert(!s.players.p2.field.spirits.includes(oppTarget), "CB02-006-e1：BP10000以下破壊")
        // 煌臨のカード選択が出て選択→究極体がレオモンの上に煌臨
        assert(s.pendingChoice !== null, "CB02-006-e1：任意煌臨の選択が出る")
        if (s.pendingChoice!.kind === "card") {
            ok(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        } else {
            pickOpt(s, "p1", (o) => o === "発動する" || o.includes("煌臨"), "CB02-006-e1：煌臨承諾")
        }
        while (s.pendingChoice !== null) {
            const pc = s.pendingChoice
            if (pc.kind === "card") ok(s, pc.pid, { type: "resolveChoice", cardIndex: 0 })
            else if (pc.options && pc.options.length > 0) ok(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            else break
        }
        const kourined = s.players.p1.field.spirits.find((sp) => sp.cardId === DUMMY_ULT_RED)
        assert(kourined !== undefined, "CB02-006-e1：条件無視で究極体が煌臨した")
        assert((kourined!.kourinOrigins ?? []).includes("CB02-006"), "CB02-006-e1：レオモンが煌臨元に入った")

        // e2：【超進化：赤】
        const s2 = game("p1", "attack", false)
        const leo2 = put(s2, "p1", "CB02-006", 3) // Lv2
        s2.players.p1.hand = [DUMMY_PERFECT_RED]
        ok(s2, "p1", { type: "attack", instanceId: leo2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_RED), "CB02-006-e2：レオモン【超進化：赤】")
    }

    // =========================================================================
    // 7. 紫5枚（010・011・012・013・014）の全効果網羅
    // =========================================================================
    // 7a. CB02-010 ピコデビモン e1（召喚時1ドロー）＋ e2（【進化：紫】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-010", "CB02-012"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        assert(s.players.p1.hand.length === 2, "CB02-010-e1：召喚時1ドロー")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-012"), "CB02-010-e2：ピコデビモン【進化：紫】")
    }
    // 7b. CB02-011 ガブモン e1（2枚オープン、アグモンがいれば3枚オープン→成熟期/完全体1枚回収、残り破棄）＋ e2（【進化：紫】）
    {
        // アグモンあり→3枚目の成熟期まで届く
        const s = game("p1", "main", false)
        put(s, "p1", "CB02-001", 1) // 場にアグモン
        s.players.p1.hand = ["CB02-011"]
        s.players.p1.reserve = 10
        s.players.p1.deck = [VAN, VAN, "CB02-012", VAN]
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(s.players.p1.hand.includes("CB02-012"), "CB02-011-e1：場にアグモンがいれば3枚目の成熟期を回収できる")
        assert(s.players.p1.trashCards.length === 2, "CB02-011-e1：残った2枚は破棄する")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-012"), "CB02-011-e2：ガブモン【進化：紫】")

        // アグモンなし→2枚オープンなので3枚目の成熟期には届かない
        const s2 = game("p1", "main", false)
        s2.players.p1.hand = ["CB02-011"]
        s2.players.p1.reserve = 10
        s2.players.p1.deck = [VAN, VAN, "CB02-012", VAN]
        ok(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s2.players.p1.hand.length === 0, "CB02-011-e1：アグモンなし時は2枚オープンなので3枚目には届かない")
        assert(s2.players.p1.trashCards.length === 2, "CB02-011-e1：オープンした2枚は破棄される")
    }
    // 7c. CB02-012 ガルルモン e1（【超進化：紫】）＋ e2（Lv2アタック時相手コア1→リザーブで1ドロー）
    {
        const s = game("p1", "attack", false)
        const garu = put(s, "p1", "CB02-012", 3) // Lv2は3コア
        const opp = put(s, "p2", VAN, 2)
        const oppResBefore = s.players.p2.reserve
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: garu.instanceId })
        assert(opp.cores === 1 && s.players.p2.reserve === oppResBefore + 1, "CB02-012-e2：相手スピリットから1コアをリザーブへ")
        assert(s.players.p1.hand.length === 1, "CB02-012-e2：コアを置いたので1ドロー")

        const s2 = game("p1", "attack", false)
        const garu2 = put(s2, "p1", "CB02-012", 1)
        s2.players.p1.hand = [DUMMY_PERFECT_PUR]
        ok(s2, "p1", { type: "attack", instanceId: garu2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_PUR), "CB02-012-e1：ガルルモン【超進化：紫】")
    }
    // 7d. CB02-013 オーガモン e1（【超進化：紫】）
    {
        const s = game("p1", "attack", false)
        const ogre = put(s, "p1", "CB02-013", 1)
        s.players.p1.hand = [DUMMY_PERFECT_PUR]
        ok(s, "p1", { type: "attack", instanceId: ogre.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_PUR), "CB02-013-e1：オーガモン【超進化：紫】")
    }
    // 7e. CB02-014 デビモン e1（アタック時トラッシュのデビモン以外の成長期/成熟期を無償召喚）＋ e2（【超進化：紫】）
    {
        const s = game("p1", "attack", false)
        const devi = put(s, "p1", "CB02-014", 3) // Lv2
        s.players.p1.trashCards = ["CB02-014", "CB02-010"] // デビモンは対象外、ピコデビモンは対象
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: devi.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-010"), "CB02-014-e1：トラッシュからピコデビモンを無償召喚")
        assert(s.players.p1.trashCards.includes("CB02-014"), "CB02-014-e1：トラッシュのデビモン自身は対象外")

        const s2 = game("p1", "attack", false)
        const devi2 = put(s2, "p1", "CB02-014", 3)
        s2.players.p1.hand = [DUMMY_PERFECT_PUR]
        ok(s2, "p1", { type: "attack", instanceId: devi2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_PUR), "CB02-014-e2：デビモン【超進化：紫】")
    }

    // =========================================================================
    // 8. 緑5枚（020・021・022・023・024）の全効果網羅
    // =========================================================================
    // 8a. CB02-020 テントモン e1（召喚時ボイド→自身1コア）＋ e2（【進化：緑】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-020", "CB02-023"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) // 2コア置き＋召喚時1コア＝3コア(Lv2)
        const tento = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-020")!
        assert(tento.cores === 3, `CB02-020-e1：ボイドから自身に1コア置く（実測: ${tento.cores}）`)
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-023"), "CB02-020-e2：テントモン【進化：緑】")
    }
    // 8b. CB02-021 パルモン e1（召喚時3枚オープン：緑の成熟期〜究極体1枚）＋ e2（【進化：緑】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-021"]
        s.players.p1.reserve = 10
        s.players.p1.deck = ["CB02-023", VAN, VAN, VAN]
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(s.players.p1.hand.includes("CB02-023"), "CB02-021-e1：緑の成熟期を手札に加える")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-023"), "CB02-021-e2：パルモン【進化：緑】")
    }
    // 8c. CB02-022 ウッドモン e1（【進化】で召喚時のみ手札全破棄→相手手札枚数ドロー／通常召喚は不発）＋ e2（【超進化：緑】）
    {
        // 【進化】で召喚→発火
        const s = game("p1", "main", false)
        put(s, "p1", "CB02-020", 3)
        s.players.p1.hand = ["CB02-022", VAN]
        s.players.p2.hand = [VAN, VAN, VAN, VAN] // 相手手札4枚
        ok(s, "p1", { type: "nextPhase" }) // テントモン【進化：緑】→ウッドモン召喚→手札全破棄→4ドロー
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-022"), "CB02-022：【進化】で召喚された")
        // 手札全破棄→相手手札4枚ドロー＋召喚完了後に戻ったテントモン1枚＝計5枚
        assert(s.players.p1.hand.length === 5 && s.players.p1.hand.includes("CB02-020"), `CB02-022-e1：手札全破棄→4ドロー＋戻ったテントモンで5枚（実測: ${s.players.p1.hand.length}）`)

        // 通常召喚→不発
        const s2 = game("p1", "main", false)
        s2.players.p1.hand = ["CB02-022", VAN]
        s2.players.p1.reserve = 10
        s2.players.p2.hand = [VAN, VAN, VAN, VAN]
        ok(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s2.players.p1.hand.length === 1 && s2.players.p1.hand[0] === VAN, "CB02-022-e1：通常召喚では手札全破棄ドローは不発")

        // e2：【超進化：緑】
        s2.phase = "attack"
        const wood = s2.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-022")!
        wood.cores = 3 // Lv2
        s2.players.p1.hand = [DUMMY_PERFECT_GRN]
        ok(s2, "p1", { type: "attack", instanceId: wood.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_GRN), "CB02-022-e2：ウッドモン【超進化：緑】")
    }
    // 8d. CB02-023 トゲモン e1（アタック時相手1体疲労＆ボイド→自身1コア）＋ e2（【超進化：緑】）
    {
        const s = game("p1", "attack", false)
        const toge = put(s, "p1", "CB02-023", 1)
        const opp = put(s, "p2", VAN, 1)
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: toge.instanceId })
        assert(opp.isRested, "CB02-023-e1：相手スピリット1体を疲労させる")
        assert(toge.cores === 2, `CB02-023-e1：ボイドから自身に1コア置く（実測: ${toge.cores}）`)

        const s2 = game("p1", "attack", false)
        const toge2 = put(s2, "p1", "CB02-023", 3) // Lv2
        s2.players.p1.hand = [DUMMY_PERFECT_GRN]
        ok(s2, "p1", { type: "attack", instanceId: toge2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_GRN), "CB02-023-e2：トゲモン【超進化：緑】")
    }
    // 8e. CB02-024 カブテリモン e1a（召喚時疲労）＋ e1b（アタック時疲労）＋ e2（【超進化：緑】）＋ e3（Lv2アタック時疲労相手をデッキトップ）
    {
        const s = game("p1", "main", false)
        const opp1 = put(s, "p2", VAN, 1)
        s.players.p1.hand = ["CB02-024"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        assert(opp1.isRested, "CB02-024-e1a：召喚時に相手1体を疲労")
        const kabu = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-024")!
        const opp2 = put(s, "p2", VAN, 1)
        s.phase = "attack"
        ok(s, "p1", { type: "attack", instanceId: kabu.instanceId })
        assert(opp2.isRested, "CB02-024-e1b：アタック時に相手1体を疲労")
        assert(s.players.p2.field.spirits.length === 1, "CB02-024-e3：疲労状態の相手1体をデッキの上に戻した")

        const s2 = game("p1", "attack", false)
        const kabu2 = put(s2, "p1", "CB02-024", 1)
        s2.players.p1.hand = [DUMMY_PERFECT_GRN]
        ok(s2, "p1", { type: "attack", instanceId: kabu2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_GRN), "CB02-024-e2：カブテリモン【超進化：緑】")
    }

    // =========================================================================
    // 9. 白4枚（027・028・029・030）の全効果網羅
    // =========================================================================
    // 9a. CB02-027 ゴツモン e1（召喚時3枚オープン：白成熟期〜究極体1枚）＋ e2（【進化：白】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-027"]
        s.players.p1.reserve = 10
        s.players.p1.deck = ["CB02-029", VAN, VAN, VAN]
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(s.players.p1.hand.includes("CB02-029"), "CB02-027-e1：白の成熟期を手札に加える")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-029"), "CB02-027-e2：ゴツモン【進化：白】")
    }
    // 9b. CB02-028 ハグルモン e1（召喚時、自身以外の成長期にボイド→1コア）＋ e2（【進化：白】）
    {
        const s = game("p1", "main", false)
        const allyChild = put(s, "p1", "CB02-027", 1) // 他の成長期
        s.players.p1.hand = ["CB02-028", "CB02-029"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(allyChild.cores === 2, `CB02-028-e1：自身以外の成長期にボイドから1コア（実測: ${allyChild.cores}）`)
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-029"), "CB02-028-e2：ハグルモン【進化：白】")
    }
    // 9c. CB02-029 タンクモン e1（召喚時相手1体手札戻し）＋ e2（【超進化：白】）
    {
        const s = game("p1", "main", false)
        const opp = put(s, "p2", VAN, 1)
        s.players.p1.hand = ["CB02-029"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VAN), "CB02-029-e1：相手スピリット1体を手札に戻す")
        const tank = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-029")!
        s.phase = "attack"
        s.players.p1.hand = [DUMMY_PERFECT_WHT]
        ok(s, "p1", { type: "attack", instanceId: tank.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_WHT), "CB02-029-e2：タンクモン【超進化：白】")
    }
    // 9d. CB02-030 メカノリモン e1（相手アタックステップBP+5000）＋ e2a（アタック時超進化）＋ e2b（ブロック時超進化）＋ e3（Lv2疲労ブロック可）
    {
        // e1＋e3＋e2b（相手アタック時）
        const s = game("p2", "attack", false)
        const meka = put(s, "p1", "CB02-030", 3) // Lv2 元BP6000
        meka.isRested = true
        assert(effectiveBp(s, "p1", meka) === 11000, `CB02-030-e1：相手アタックステップ中はBP+5000（期待11000、実測${effectiveBp(s, "p1", meka)}）`)
        const oppAtk = put(s, "p2", VAN, 1)
        s.players.p1.hand = [DUMMY_PERFECT_WHT]
        ok(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        ok(s, "p1", { type: "pass" })
        ok(s, "p2", { type: "pass" })
        ok(s, "p1", { type: "block", instanceId: meka.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_WHT), "CB02-030-e3/e2b：疲労ブロック可＆ブロック時【超進化：白】")

        // e1不発（自分ターン）＋e2a（アタック時超進化）
        const s2 = game("p1", "attack", false)
        const meka2 = put(s2, "p1", "CB02-030", 3)
        assert(effectiveBp(s2, "p1", meka2) === 6000, "CB02-030-e1：自分ターンはBP+5000されない")
        s2.players.p1.hand = [DUMMY_PERFECT_WHT]
        ok(s2, "p1", { type: "attack", instanceId: meka2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_WHT), "CB02-030-e2a：アタック時【超進化：白】")
    }

    // =========================================================================
    // 10. 黄5枚（037・038・039・040・041）＋ 混色1枚（042）の全効果網羅
    // =========================================================================
    // 10a. CB02-037 パタモン e1（3枚オープン：黄成熟期〜究極体1枚）＋ e2（【進化：黄】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-037"]
        s.players.p1.reserve = 10
        s.players.p1.deck = ["CB02-039", VAN, VAN, VAN]
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(s.players.p1.hand.includes("CB02-039"), "CB02-037-e1：黄の成熟期を手札に加える")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-039"), "CB02-037-e2：パタモン【進化：黄】")
    }
    // 10b. CB02-038 プロットモン e1（破壊時相手1体疲労で疲労残存）＋ e2（【進化：黄】）
    {
        const s = game("p1", "main", false)
        const plot = put(s, "p1", "CB02-038", 2) // Lv2
        const opp = put(s, "p2", VAN, 1)
        destroySpirit(s, "p1", plot.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic", sourceColors: ["red"] })
        assert(s.players.p1.field.spirits.includes(plot) && plot.isRested, "CB02-038-e1：相手1体を疲労させて疲労状態で残る")
        assert(opp.isRested, "CB02-038-e1：相手スピリットが疲労した")

        // e2：【進化：黄】
        s.players.p1.hand = ["CB02-039"]
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-039"), "CB02-038-e2：プロットモン【進化：黄】")
    }
    // 10c. CB02-039 テイルモン e1（アタック時トップ1枚オープン：完全体ならライフ+1、オープン札は常に手札へ）＋ e2（【超進化：黄】）
    {
        // 完全体あり→ライフ+1＋手札へ
        const s = game("p1", "attack", false)
        const tail = put(s, "p1", "CB02-039", 1)
        const lifeBefore = s.players.p1.life
        s.players.p1.hand = []
        s.players.p1.deck = [DUMMY_PERFECT_YEL, VAN, VAN]
        ok(s, "p1", { type: "attack", instanceId: tail.instanceId })
        assert(s.players.p1.hand.includes(DUMMY_PERFECT_YEL), "CB02-039-e1：オープンした完全体を手札に加える")
        assert(s.players.p1.life === lifeBefore + 1, "CB02-039-e1：完全体ならライフ+1")

        // 非完全体→ライフ不変だが手札へ
        const s2 = game("p1", "attack", false)
        const tail2 = put(s2, "p1", "CB02-039", 1)
        const lifeBefore2 = s2.players.p1.life
        s2.players.p1.hand = []
        s2.players.p1.deck = [VAN, "CB02-001", "CB02-002"]
        ok(s2, "p1", { type: "attack", instanceId: tail2.instanceId })
        assert(s2.players.p1.hand.includes(VAN) && s2.players.p1.life === lifeBefore2, "CB02-039-e1：非完全体はライフ不変で手札に加わる")

        // e2：【超進化：黄】
        const s3 = game("p1", "attack", false)
        const tail3 = put(s3, "p1", "CB02-039", 2) // Lv2
        s3.players.p1.hand = [DUMMY_PERFECT_YEL]
        ok(s3, "p1", { type: "attack", instanceId: tail3.instanceId })
        assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_YEL), "CB02-039-e2：テイルモン【超進化：黄】")
    }
    // 10d. CB02-040 ユニモン e1（【超進化：黄】）＋ e2（Lv2アタック時BP-5000＆0で破壊）
    {
        const s = game("p1", "attack", false)
        const uni = put(s, "p1", "CB02-040", 3) // Lv2
        const oppWeak = put(s, "p2", VAN, 1) // BP1000 -> 0 -> 破壊
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: uni.instanceId })
        assert(!s.players.p2.field.spirits.includes(oppWeak), "CB02-040-e2：BP-5000で0になり破壊")

        // BP6000はBP1000残って破壊されない
        const s2 = game("p1", "attack", false)
        const uni2 = put(s2, "p1", "CB02-040", 3)
        const oppBig = put(s2, "p2", DUMMY_PERFECT_RED, 1) // BP6000 -> 1000
        s2.players.p1.hand = []
        ok(s2, "p1", { type: "attack", instanceId: uni2.instanceId })
        assert(s2.players.p2.field.spirits.includes(oppBig) && effectiveBp(s2, "p2", oppBig) === 1000, "CB02-040-e2：BPが残れば破壊されない")

        // e1：【超進化：黄】
        const s3 = game("p1", "attack", false)
        const uni3 = put(s3, "p1", "CB02-040", 1)
        s3.players.p1.hand = [DUMMY_PERFECT_YEL]
        ok(s3, "p1", { type: "attack", instanceId: uni3.instanceId })
        assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_YEL), "CB02-040-e1：ユニモン【超進化：黄】")
    }
    // 10e. CB02-041 エンジェモン e1（アタック時BP-6000、または呪鬼/夜族にBP-12000＆0で破壊）＋ e2（【超進化：黄】）
    {
        // モード1：BP-6000で破壊
        const s = game("p1", "attack", false)
        const ange = put(s, "p1", "CB02-041", 1)
        const oppWeak = put(s, "p2", VAN, 1) // BP1000
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: ange.instanceId })
        assert(!s.players.p2.field.spirits.includes(oppWeak), "CB02-041-e1：BP-6000で0になり破壊")

        // モード2：呪鬼にBP-12000（BP9000の完全体紫Lv2を破壊）
        const s2 = game("p1", "attack", true)
        const ange2 = put(s2, "p1", "CB02-041", 1)
        const oppJuki = put(s2, "p2", DUMMY_PERFECT_PUR, 3) // 呪鬼・BP9000
        s2.players.p1.hand = []
        ok(s2, "p1", { type: "attack", instanceId: ange2.instanceId })
        pickOpt(s2, "p1", (o) => o.includes("12000"), "CB02-041-e1：呪鬼/夜族BP-12000モードを選ぶ")
        assert(!s2.players.p2.field.spirits.includes(oppJuki), "CB02-041-e1：呪鬼BP9000をBP-12000で破壊")

        // e2：【超進化：黄】
        const s3 = game("p1", "attack", false)
        const ange3 = put(s3, "p1", "CB02-041", 3) // Lv2
        s3.players.p1.hand = [DUMMY_PERFECT_YEL]
        ok(s3, "p1", { type: "attack", instanceId: ange3.instanceId })
        assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_YEL), "CB02-041-e2：エンジェモン【超進化：黄】")
    }
    // 10f. CB02-042 ウィザーモン e1（召喚時2ドロー）＋ e2（相手破壊時召喚／自分破壊不発）＋ e3（相手消滅時召喚）＋ e4a/e4b（Lv2アタック/ブロック時【超進化：紫/黄】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-042"]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.hand.length === 2, "CB02-042-e1：召喚時2ドロー")

        // e2：相手破壊でテイルモン召喚
        const wiz = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-042")!
        s.players.p1.hand = ["CB02-039"]
        destroySpirit(s, "p1", wiz.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic", sourceColors: ["red"] })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-039"), "CB02-042-e2：相手破壊時にテイルモン無償召喚")

        // e2不発：自分効果による破壊
        const sOwn = game("p1", "main", false)
        const wizOwn = put(sOwn, "p1", "CB02-042", 1)
        sOwn.players.p1.hand = ["CB02-039"]
        destroySpirit(sOwn, "p1", wizOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic", sourceColors: ["red"] })
        assert(!sOwn.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-039"), "CB02-042-e2：自分の破壊では不発")

        // e3：相手効果による消滅でエンジェウーモン召喚（CB02-012 Lv2=3コアのコア除去を利用）
        const sVan = game("p2", "attack", false)
        put(sVan, "p1", "CB02-042", 1)
        sVan.players.p1.hand = [DUMMY_PERFECT_YEL] // 名前: エンジェウーモン
        const oppGaru = put(sVan, "p2", "CB02-012", 3) // Lv2アタック時相手1体から1コア→リザーブ
        ok(sVan, "p2", { type: "attack", instanceId: oppGaru.instanceId })
        assert(sVan.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_YEL), "CB02-042-e3：相手による消滅時にエンジェウーモン無償召喚")

        // e4a：Lv2(3コア)アタック時【超進化：紫/黄】
        const sAtk = game("p1", "attack", false)
        const wizAtk = put(sAtk, "p1", "CB02-042", 3) // Lv2は3コア
        sAtk.players.p1.hand = [DUMMY_PERFECT_PUR]
        ok(sAtk, "p1", { type: "attack", instanceId: wizAtk.instanceId })
        assert(sAtk.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_PUR), "CB02-042-e4a：アタック時【超進化：紫/黄】")

        // e4b：Lv2(3コア)ブロック時【超進化：紫/黄】
        const sBlk = game("p2", "attack", false)
        const wizBlk = put(sBlk, "p1", "CB02-042", 3) // Lv2は3コア
        const oppAtk = put(sBlk, "p2", VAN, 1)
        sBlk.players.p1.hand = [DUMMY_PERFECT_YEL]
        ok(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        ok(sBlk, "p1", { type: "pass" })
        ok(sBlk, "p2", { type: "pass" })
        ok(sBlk, "p1", { type: "block", instanceId: wizBlk.instanceId })
        assert(sBlk.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_YEL), "CB02-042-e4b：ブロック時【超進化：紫/黄】")
    }

    // =========================================================================
    // 11. 青3枚（045・047・048）＋ 6色2枚（054・055）＋ ネクサス2枚（062・064）の全効果網羅
    // =========================================================================
    // 11a. CB02-045 ゴマモン e1（3枚オープン：青成熟期〜究極体1枚）＋ e2（【進化：青】）
    {
        const s = game("p1", "main", false)
        s.players.p1.hand = ["CB02-045"]
        s.players.p1.reserve = 10
        s.players.p1.deck = ["CB02-047", VAN, VAN, VAN]
        ok(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
        assert(s.players.p1.hand.includes("CB02-047"), "CB02-045-e1：青の成熟期を手札に加える")
        ok(s, "p1", { type: "nextPhase" })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-047"), "CB02-045-e2：ゴマモン【進化：青】")
    }
    // 11b. CB02-047 イッカクモン e1（【超進化：青】）＋ e2（Lv3アタック時3枚破棄：マジック／アクセル／不発）
    {
        // マジック破棄→コスト5以下破壊
        const s = game("p1", "attack", false)
        const ikka = put(s, "p1", "CB02-047", 5) // Lv3
        const opp = put(s, "p2", DUMMY_COST5_SP, 1) // コスト5
        s.players.p2.deck = [FLASH_MAGIC, VAN, VAN, VAN]
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: ikka.instanceId })
        assert(!s.players.p2.field.spirits.includes(opp), "CB02-047-e2：マジック破棄でコスト5以下を破壊")

        // 【アクセル】持ちスピリット破棄→コスト5以下破壊
        const s2 = game("p1", "attack", false)
        const ikka2 = put(s2, "p1", "CB02-047", 5)
        const opp2 = put(s2, "p2", DUMMY_COST5_SP, 1)
        s2.players.p2.deck = [ACCEL_SP, VAN, VAN, VAN]
        s2.players.p1.hand = []
        ok(s2, "p1", { type: "attack", instanceId: ikka2.instanceId })
        assert(!s2.players.p2.field.spirits.includes(opp2), "CB02-047-e2：【アクセル】持ちスピリット破棄でコスト5以下を破壊")

        // 通常スピリットのみ→破壊しない
        const s3 = game("p1", "attack", false)
        const ikka3 = put(s3, "p1", "CB02-047", 5)
        const opp3 = put(s3, "p2", DUMMY_COST5_SP, 1)
        s3.players.p2.deck = [VAN, VAN, VAN, VAN]
        s3.players.p1.hand = []
        ok(s3, "p1", { type: "attack", instanceId: ikka3.instanceId })
        assert(s3.players.p2.field.spirits.includes(opp3), "CB02-047-e2：マジック/アクセルが無ければ破壊不発")

        // e1：【超進化：青】
        const s4 = game("p1", "attack", false)
        const ikka4 = put(s4, "p1", "CB02-047", 1)
        s4.players.p1.hand = [DUMMY_PERFECT_BLU]
        ok(s4, "p1", { type: "attack", instanceId: ikka4.instanceId })
        assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_BLU), "CB02-047-e1：イッカクモン【超進化：青】")
    }
    // 11c. CB02-048 シードラモン e1（アタック時コスト5以下破壊→破壊したら次リフレッシュ回復不可／対象なしで回復可）＋ e2（【超進化：青】）
    {
        const s = game("p1", "attack", false)
        const sea = put(s, "p1", "CB02-048", 1)
        const opp = put(s, "p2", DUMMY_COST5_SP, 1)
        s.players.p1.hand = []
        ok(s, "p1", { type: "attack", instanceId: sea.instanceId })
        assert(!s.players.p2.field.spirits.includes(opp), "CB02-048-e1：コスト5以下破壊")
        // 次リフレッシュステップ（p1ターン開始）で回復しない
        s.battle = null
        s.isFlashTiming = false
        s.turnPlayer = "p1"
        runTurnStart(s)
        assert(sea.isRested, "CB02-048-e1：破壊したので次の自分のリフレッシュステップで回復できない")

        // 対象なしで破壊しなかった場合は回復できる
        const s2 = game("p1", "attack", false)
        const sea2 = put(s2, "p1", "CB02-048", 1)
        s2.players.p1.hand = []
        ok(s2, "p1", { type: "attack", instanceId: sea2.instanceId })
        s2.battle = null
        s2.isFlashTiming = false
        s2.turnPlayer = "p1"
        runTurnStart(s2)
        assert(!sea2.isRested, "CB02-048-e1：破壊していなければ次のリフレッシュステップで回復する")

        // e2：【超進化：青】
        const s3 = game("p1", "attack", false)
        const sea3 = put(s3, "p1", "CB02-048", 4) // Lv2は4コア
        s3.players.p1.hand = [DUMMY_PERFECT_BLU]
        ok(s3, "p1", { type: "attack", instanceId: sea3.instanceId })
        assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_BLU), "CB02-048-e2：シードラモン【超進化：青】")
    }
    // 11d. CB02-054 スカモン e1（【超進化：コスト6】コスト6のみ対象・コスト5対象外）
    {
        const s = game("p1", "attack", true)
        const suka = put(s, "p1", "CB02-054", 1)
        s.players.p1.hand = [DUMMY_COST5_SP] // コスト5は対象外
        ok(s, "p1", { type: "attack", instanceId: suka.instanceId })
        assert(s.pendingChoice === null, "CB02-054-e1：コスト5は【超進化：コスト6】の対象外")

        const s2 = game("p1", "attack", false)
        const suka2 = put(s2, "p1", "CB02-054", 1)
        s2.players.p1.hand = [DUMMY_PERFECT_RED] // コスト6
        ok(s2, "p1", { type: "attack", instanceId: suka2.instanceId })
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_RED), "CB02-054-e1：スカモン【超進化：コスト6】")
    }
    // 11e. CB02-055 ヌメモン e1（Lv1【超進化：コスト5】）＋ e2（Lv2【超進化：完全体＆巨獣】）
    {
        // Lv1：コスト5
        const s = game("p1", "attack", false)
        const nume = put(s, "p1", "CB02-055", 1) // Lv1
        s.players.p1.hand = [DUMMY_COST5_SP]
        ok(s, "p1", { type: "attack", instanceId: nume.instanceId })
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_COST5_SP), "CB02-055-e1：ヌメモンLv1【超進化：コスト5】")

        // Lv2：完全体のみ（巨獣なし）は対象外
        const s2 = game("p1", "attack", true)
        const nume2 = put(s2, "p1", "CB02-055", 4) // Lv2
        s2.players.p1.hand = [DUMMY_PERFECT_GRN] // 完全体＋殻人（巨獣なし）
        ok(s2, "p1", { type: "attack", instanceId: nume2.instanceId })
        assert(s2.pendingChoice === null, "CB02-055-e2：巨獣を持たない完全体は対象外")

        // Lv2：完全体＋巨獣で召喚
        const s3 = game("p1", "attack", false)
        const nume3 = put(s3, "p1", "CB02-055", 4) // Lv2
        s3.players.p1.hand = [DUMMY_PERFECT_BEAST]
        ok(s3, "p1", { type: "attack", instanceId: nume3.instanceId })
        assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === DUMMY_PERFECT_BEAST), "CB02-055-e2：ヌメモンLv2【超進化：完全体＆巨獣】")
    }
    // 11f. CB02-062 ファイル島 e1（メイン成熟期召喚時5色シンボル扱い）＋ e2（Lv2【超進化】発揮時ボイド→自分スピリット1コア／辞退不発）
    {
        const s = game("p1", "main", false)
        const tankCard = getCard("CB02-029") // 白・成熟期・白軽減あり
        const costBefore = effectiveCost(s, "p1", tankCard)
        put(s, "p1", "CB02-062", 1) // Lv2（緑ネクサス1枚）
        const costAfter = effectiveCost(s, "p1", tankCard)
        assert(costAfter === costBefore - 1, `CB02-062-e1：メインで成熟期召喚時に白シンボル扱いで1軽減（前${costBefore}→後${costAfter}）`)

        // e2：Lv2【超進化】発揮時ボイド→自分のスピリットに1コア
        s.phase = "attack"
        const birdra = put(s, "p1", "CB02-003", 1)
        s.players.p1.hand = [DUMMY_PERFECT_RED]
        s.players.p1.reserve = 10
        ok(s, "p1", { type: "attack", instanceId: birdra.instanceId })
        const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === DUMMY_PERFECT_RED)!
        // 召喚時に置いた1コア＋ファイル島Lv2の1コア＝2コア
        assert(summoned.cores === 2, `CB02-062-e2：【超進化】発揮でボイドから自分スピリットに1コア（期待2、実測${summoned.cores}）`)

        // e2不発：【超進化】辞退時は増えない
        const sDec = game("p1", "attack", true)
        put(sDec, "p1", "CB02-062", 1)
        const birdraDec = put(sDec, "p1", "CB02-003", 1)
        sDec.players.p1.hand = [DUMMY_PERFECT_RED]
        sDec.players.p1.reserve = 10
        ok(sDec, "p1", { type: "attack", instanceId: birdraDec.instanceId })
        ok(sDec, "p1", { type: "resolveChoice" }) // 辞退
        assert(birdraDec.cores === 1, `CB02-062-e2：【超進化】辞退時はコアが増えない（実測${birdraDec.cores}）`)
    }
    // 11g. CB02-064 ムゲンマウンテン e1（紫【進化】発揮時相手1コア→リザーブ／赤【進化】・辞退は不発）＋ e2（Lv2紫成熟期〜究極体維持コスト-1・最低1）
    {
        // e1：紫【進化】で発火
        const s = game("p1", "main", false)
        put(s, "p1", "CB02-064", 0)
        put(s, "p1", "CB02-010", 3) // ピコデビモン（紫・Lv2【進化：紫】）
        const opp = put(s, "p2", VAN, 2)
        const oppResBefore = s.players.p2.reserve
        s.players.p1.hand = ["CB02-012"]
        ok(s, "p1", { type: "nextPhase" })
        assert(opp.cores === 1 && s.players.p2.reserve === oppResBefore + 1, "CB02-064-e1：紫【進化】発揮で相手スピリットから1コア→リザーブ")

        // e1不発：赤【進化】では発火しない
        const sRed = game("p1", "main", false)
        put(sRed, "p1", "CB02-064", 0)
        put(sRed, "p1", "CB02-001", 3) // アグモン（赤・【進化：赤】）
        const oppRed = put(sRed, "p2", VAN, 2)
        sRed.players.p1.hand = ["CB02-003"]
        ok(sRed, "p1", { type: "nextPhase" })
        assert(oppRed.cores === 2, "CB02-064-e1：赤【進化】では相手コアは取らない")

        // e1不発：紫【進化】を辞退したとき
        const sDec = game("p1", "main", true)
        put(sDec, "p1", "CB02-064", 0)
        put(sDec, "p1", "CB02-010", 3)
        const oppDec = put(sDec, "p2", VAN, 2)
        sDec.players.p1.hand = ["CB02-012"]
        ok(sDec, "p1", { type: "nextPhase" })
        ok(sDec, "p1", { type: "resolveChoice" }) // 辞退
        assert(oppDec.cores === 2, "CB02-064-e1：紫【進化】辞退時は不発")

        // e2：Lv2紫の成熟期/完全体/究極体のLv維持コスト-1（最低1）
        const sLv = game("p1", "main", false)
        put(sLv, "p1", "CB02-064", 2) // Lv2
        const garu = put(sLv, "p1", "CB02-012", 2) // 紫・成熟期・通常Lv1(1)/Lv2(3) → -1(最低1)で2コアでLv2！
        refreshLevelAsOverrides(sLv)
        assert(currentLevel(garu).level === 2, `CB02-064-e2：維持コスト-1で2コアでLv2（実測Lv${currentLevel(garu).level}）`)
        const piko = put(sLv, "p1", "CB02-010", 2) // 紫・成長期（対象外・通常Lv2は3コア）
        refreshLevelAsOverrides(sLv)
        assert(currentLevel(piko).level === 1, "CB02-064-e2：成長期は対象外なので2コアのままLv1")
    }

    console.log("すべてのチェックに合格しました 🎉（part1980 全33枚）")
} finally {
    for (const c of DUMMY_CARDS) CARD_DB.delete(c.cardId)
}
