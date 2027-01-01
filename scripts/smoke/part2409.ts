// smoke パート2409（BS5253 u11：BS52-RV005・BS52-074・BS53-078・BS52-CP03 と F5253-15・F5253-16・F5253-20・F5253-21）
// 設計参照: docs/design/BS5253_PLAN_basic.md・docs/design/BS5253_PARTS.md
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { cantBlockReason, cardHasFamily, instColors } from "../../shared/rules"

const RV005 = "BS52-RV005" // 魔導女皇アンブロシウス（スピリット／黄／コスト7）
const M074 = "BS52-074" // ネイチャーメナス（マジック／黄／コスト3）
const M078 = "BS53-078" // スパルタンスロー（マジック／青／コスト4）
const CP03 = "BS52-CP03" // 魔羯大鎌シュタインスライサー（ブレイヴ／紫／コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST4_SP = "BS01-013" // タウロスナイト（赤・コスト4）
const COST7_SP = "BS01-023" // 原始鳥フェニキオス（赤・コスト7）
const KODO_SP = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（赤・コスト6・光導）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（紫・創界神）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・コスト4・メイン＋フラッシュ）

// 合成テストカード（創界神デメテール・創界神ラクシュミーは未実装のため登録し finally で片付ける）
const GW_DEMETER = "TEST-U11-DEMETER"
const GW_LAKSHMI = "TEST-U11-LAKSHMI"
const MAIN_ONLY_MAG = "TEST-U11-MAIN-ONLY-MAG"
const LIFE_DMG_MAG = "TEST-U11-LIFE-DMG-MAG"
const SYNTHETIC_IDS = [GW_DEMETER, GW_LAKSHMI, MAIN_ONLY_MAG, LIFE_DMG_MAG]

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RV005).name === "魔導女皇アンブロシウス" && getCard(RV005).type === "spirit" && getCard(RV005).cost === 7, "RV005確認")
    assert(getCard(M074).name === "ネイチャーメナス" && getCard(M074).type === "magic" && getCard(M074).colors.includes("yellow"), "M074確認")
    assert(getCard(M078).name === "スパルタンスロー" && getCard(M078).type === "magic" && getCard(M078).colors.includes("blue"), "M078確認")
    assert(getCard(CP03).name === "魔羯大鎌シュタインスライサー" && getCard(CP03).type === "brave" && getCard(CP03).braveKind === "saga", "CP03確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(COST4_SP).type === "spirit" && getCard(COST4_SP).cost === 4, "COST4_SP確認")
    assert(getCard(COST7_SP).type === "spirit" && getCard(COST7_SP).cost === 7, "COST7_SP確認")
    assert(getCard(KODO_SP).type === "spirit" && getCard(KODO_SP).family.includes("光導"), "KODO_SP確認")
    assert(getCard(GW_OSIRIS).nexusKind === "grandwalker" && getCard(GW_OSIRIS).colors.includes("purple"), "GW_OSIRIS確認")
    assert(getCard(GW_APOLLO).nexusKind === "grandwalker", "GW_APOLLO確認")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAW確認")
}

function registerSyntheticCards(): void {
    CARD_DB.set(GW_DEMETER, {
        ...getCard(GW_APOLLO),
        cardId: GW_DEMETER,
        name: "創界神デメテール",
        colors: ["yellow"],
        reduction: ["yellow"],
        symbol: ["god"],
        oracle: { targets: [{ family: "導魔" }], limit: null },
        effects: [],
    } as never)
    CARD_DB.set(GW_LAKSHMI, {
        ...getCard(GW_APOLLO),
        cardId: GW_LAKSHMI,
        name: "創界神ラクシュミー",
        colors: ["blue"],
        reduction: ["blue"],
        symbol: ["god"],
        oracle: { targets: [{ family: "導魔" }], limit: null },
        effects: [],
    } as never)
    CARD_DB.set(MAIN_ONLY_MAG, {
        ...getCard(DOUBLE_DRAW),
        cardId: MAIN_ONLY_MAG,
        name: "テストメイン限定マジック",
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        flash: false,
        effects: [
            {
                id: "TEST-U11-MAIN-ONLY-e1",
                kind: "magic",
                timing: "main",
                action: { type: "draw", count: 1 },
            },
        ],
    } as never)
    CARD_DB.set(LIFE_DMG_MAG, {
        ...getCard(DOUBLE_DRAW),
        cardId: LIFE_DMG_MAG,
        name: "テストライフ減少マジック",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        flash: true,
        effects: [
            {
                id: "TEST-U11-LIFE-DMG-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "lifeCrush", count: 1, dest: "reserve" },
            },
        ],
    } as never)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

registerSyntheticCards()
try {
    // =========================================================================
    // 1. BS52-074 ネイチャーメナス（F5253-15）
    // =========================================================================
    console.log("=== 1a. BS52-074-e1: 系統「起幻」を持つ ===")
    {
        const s = game("074-family")
        assert(cardHasFamily(s, "p1", getCard(M074), "起幻"), "BS52-074 は系統「起幻」を持つ")
    }

    console.log("=== 1b. BS52-074-e2（F5253-15 動く）: デメテールの《神託》で創界神にコア1個・トラッシュに残る ===")
    {
        const s = game("074-oracle-ok")
        s.players.p1.hand.push(GW_DEMETER)
        s.players.p1.deck.unshift(M074, VANILLA, VANILLA)
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "デメテール配置")
        const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === GW_DEMETER)!
        assert(s.players.p1.trashCards.includes(M074), "BS52-074 はトラッシュに残る")
        assert(!s.players.p1.hand.includes(M074), "BS52-074 は手札に戻らない")
        assert(gw.cores === 1, `デメテールの《神託》で創界神にコア1個（実測: ${gw.cores}）`)
    }

    console.log("=== 1c. BS52-074-e2（F5253-15 対話あり）: 創界神2つから置き先を選べる ===")
    {
        const s = game("074-oracle-interactive", true)
        const apollo = putOnField(s, "p1", GW_APOLLO, 0)
        s.players.p1.hand.push(GW_DEMETER)
        s.players.p1.deck.unshift(M074, VANILLA, VANILLA)
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "デメテール配置")
        // 配置時《神託》の承諾
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "神託の確認が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "神託を行う")
        assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(apollo.instanceId), "強制発動で置き先の創界神を選ぶ選択待ちが出る")
        const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: apollo.instanceId })
        assert(err === null, `創界神選択が通る: ${String(err)}`)
        assert(apollo.cores === 1, `選んだ創界神アポローンにコア1個が置かれる（実測: ${apollo.cores}）`)
        assert(s.players.p1.trashCards.includes(M074), "BS52-074 はトラッシュに残る")
    }

    console.log("=== 1d. BS52-074-e2（F5253-15 動かない）: デメテールの効果破棄・他創界神の神託では発揮しない ===")
    {
        const s1 = game("074-skill-no")
        const demeter = putOnField(s1, "p1", GW_DEMETER, 0)
        s1.players.p1.deck.unshift(M074)
        // 神託ではない通常のデッキ破棄（発生源はデメテール）
        resolveAction(s1, "p1", demeter, { type: "discard", side: "own", from: "deck", count: 1 }, undefined, ["yellow"], "nexus", undefined, undefined, GW_DEMETER)
        assert(demeter.cores === 0, "デメテールの《神託》以外のデッキ破棄では発揮しない")
        assert(s1.players.p1.trashCards.includes(M074), "BS52-074 はトラッシュに置かれている")

        const s2 = game("074-other-oracle-no")
        s2.players.p1.hand.push(GW_APOLLO)
        s2.players.p1.deck.unshift(M074, VANILLA, VANILLA)
        assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "アポローン配置")
        const apollo = s2.players.p1.field.grandwalkers.find((g) => g.cardId === GW_APOLLO)!
        assert(apollo.cores === 0, "創界神アポローンの《神託》では発揮しない")
    }

    console.log("=== 1e. BS52-074-e3: フラッシュ2モード選択（動く／動かない） ===")
    {
        // モード1：相手スピリット1体はアタック/ブロックできない
        const s1 = game("074-flash-m1", true)
        const oppSp = putOnField(s1, "p2", VANILLA, 1)
        s1.players.p1.hand.push(M074)
        const e1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(e1 === null && s1.pendingChoice !== null && (s1.pendingChoice.options?.length ?? 0) === 2, "選択肢は2つ両方出る")
        const m1 = s1.pendingChoice!.options![0]!
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: m1 }) === null, "モード1選択")
        if (s1.pendingChoice) assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }) === null, "対象選択")
        assert(cantBlockReason(s1, "p2", oppSp, "p1", undefined) !== null, "モード1でブロック不可になる")
        s1.turnPlayer = "p2"
        s1.phase = "attack"
        assert(handleAction(s1, "p2", { type: "attack", instanceId: oppSp.instanceId }) !== null, "モード1でアタック不可になる")

        // モード2：トラッシュの黄カード1枚除外で相手スピリット1体を手札に戻す
        const s2 = game("074-flash-m2", true)
        const oppSp2 = putOnField(s2, "p2", VANILLA, 1)
        s2.players.p1.trashCards.push(RV005)
        s2.players.p1.hand.push(M074)
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "発動")
        const m2 = s2.pendingChoice!.options![1]!
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: m2 }) === null, "モード2選択")
        while (s2.pendingChoice) {
            if (s2.pendingChoice.kind === "card") assert(handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "カード選択")
            else if (s2.pendingChoice.kind === "target") assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppSp2.instanceId }) === null, "対象選択")
            else assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "オプション選択")
        }
        assert(s2.players.p1.excludedCards.includes(RV005), "トラッシュの黄カードが除外された")
        assert(s2.players.p2.hand.includes(VANILLA) && s2.players.p2.field.spirits.length === 0, "相手スピリットが手札に戻った")

        // モード2動かない：トラッシュに黄カード無しなら戻らない
        const s3 = game("074-flash-m2-no", true)
        putOnField(s3, "p2", VANILLA, 1)
        s3.players.p1.hand.push(M074)
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "発動")
        const m2No = s3.pendingChoice!.options![1]!
        assert(handleAction(s3, "p1", { type: "resolveChoice", option: m2No }) === null, "モード2選択（黄カード無し）")
        assert(s3.players.p2.field.spirits.length === 1, "黄カードが無ければモード2は成立せず戻らない")
    }

    // =========================================================================
    // 2. BS53-078 スパルタンスロー（F5253-15）
    // =========================================================================
    console.log("=== 2a. BS53-078-e1・e2（F5253-15 動く／動かない） ===")
    {
        const s = game("078-oracle-ok")
        assert(cardHasFamily(s, "p1", getCard(M078), "起幻"), "BS53-078 は系統「起幻」を持つ")
        s.players.p1.hand.push(GW_LAKSHMI)
        s.players.p1.deck.unshift(M078, VANILLA, VANILLA)
        assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ラクシュミー配置")
        const lakshmi = s.players.p1.field.grandwalkers.find((g) => g.cardId === GW_LAKSHMI)!
        assert(lakshmi.cores === 1, `ラクシュミーの《神託》で創界神にコア1個（実測: ${lakshmi.cores}）`)
        assert(s.players.p1.trashCards.includes(M078), "BS53-078 はトラッシュに残る")

        const sNo = game("078-oracle-no")
        sNo.players.p1.hand.push(GW_APOLLO)
        sNo.players.p1.deck.unshift(M078, VANILLA, VANILLA)
        assert(handleAction(sNo, "p1", { type: "setNexus", handIndex: 0 }) === null, "アポローン配置")
        const apollo = sNo.players.p1.field.grandwalkers.find((g) => g.cardId === GW_APOLLO)!
        assert(apollo.cores === 0, "他創界神の神託では置かれない")
    }

    console.log("=== 2b. BS53-078-e3: フラッシュ破壊＋ラクシュミーコア3個ボイドでコスト7〜9破壊 ===")
    {
        const s = game("078-flash")
        const lakshmi = putOnField(s, "p1", GW_LAKSHMI, 3)
        putOnField(s, "p2", COST4_SP, 1)
        putOnField(s, "p2", COST7_SP, 1)
        s.players.p1.hand.push(M078)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "スパルタンスロー使用")
        assert(s.players.p2.field.spirits.length === 0, "コスト4とコスト7の両方が破壊された")
        assert(lakshmi.cores === 0, "ラクシュミーのコア3個がボイドに置かれた")
    }

    // =========================================================================
    // 3. BS52-CP03 魔羯大鎌シュタインスライサー（F5253-16）
    // =========================================================================
    console.log("=== 3a. BS52-CP03-e1a・e1b: スピリット合体中アタック時（無色＋コア2個除去→消滅で光導回収） ===")
    {
        const s = game("cp03-spirit-ok")
        const host = putOnField(s, "p1", COST4_SP, 1)
        const brave = putOnField(s, "p1", CP03, 1)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "コスト4スピリットに合体")
        putOnField(s, "p2", VANILLA, 2) // コア2個 → 除去で消滅
        s.players.p1.trashCards.push(KODO_SP)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
        assert(instColors(host).length === 0, "アタック中は無色扱い")
        assert(s.players.p2.field.spirits.length === 0, "相手スピリットがコア除去で消滅")
        assert(s.players.p1.hand.includes(KODO_SP), "消滅したので光導カードが手札に戻る")

        // 動かない：消滅しなければ戻らない
        const sNo = game("cp03-spirit-no")
        const host2 = putOnField(sNo, "p1", COST4_SP, 1)
        const brave2 = putOnField(sNo, "p1", CP03, 1)
        assert(handleAction(sNo, "p1", { type: "combineBrave", braveInstanceId: brave2.instanceId, hostInstanceId: host2.instanceId }) === null, "コスト4スピリットに合体")
        putOnField(sNo, "p2", VANILLA, 3) // コア3個 → 2個除去しても残る
        sNo.players.p1.trashCards.push(KODO_SP)
        sNo.phase = "attack"
        assert(handleAction(sNo, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "アタック宣言")
        assert(sNo.players.p2.field.spirits.length === 1, "相手スピリットは消滅していない")
        assert(!sNo.players.p1.hand.includes(KODO_SP), "消滅していなければ光導カードは戻らない")
    }

    console.log("=== 3b. BS52-CP03-e2（F5253-16 動く）: 光導スピリットのアタックで相手ライフコアがトラッシュへ ===")
    {
        const s = game("cp03-domain-ok")
        const gw = putOnField(s, "p1", GW_OSIRIS, 5)
        const brave = putOnField(s, "p1", CP03, 1)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: gw.instanceId }) === null, "創界神オシリスに合体")
        const attacker = putOnField(s, "p1", KODO_SP, 1)
        s.phase = "attack"
        const beforeRes = s.players.p2.reserve
        const beforeTrash = s.players.p2.trashCores
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "光導スピリットでアタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p2.life === 4, "ライフが1減った")
        assert(s.players.p2.trashCores === beforeTrash + 1, `ライフのコアがトラッシュへ置かれた（${beforeTrash} → ${s.players.p2.trashCores}）`)
        assert(s.players.p2.reserve === beforeRes, "リザーブには置かれていない")
    }

    console.log("=== 3c. BS52-CP03-e2（F5253-16 動かない）: 非光導アタック・効果ライフ減・コア4個以下ではリザーブへ ===")
    {
        // 非光導スピリットのアタック
        const s1 = game("cp03-domain-non-kodo")
        const gw1 = putOnField(s1, "p1", GW_OSIRIS, 5)
        const brave1 = putOnField(s1, "p1", CP03, 1)
        assert(handleAction(s1, "p1", { type: "combineBrave", braveInstanceId: brave1.instanceId, hostInstanceId: gw1.instanceId }) === null, "創界神オシリスに合体")
        const nonKodo = putOnField(s1, "p1", VANILLA, 1)
        s1.phase = "attack"
        const res1 = s1.players.p2.reserve
        const tr1 = s1.players.p2.trashCores
        assert(handleAction(s1, "p1", { type: "attack", instanceId: nonKodo.instanceId }) === null, "非光導でアタック")
        assert(handleAction(s1, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s1, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s1.players.p2.reserve === res1 + 1 && s1.players.p2.trashCores === tr1, "非光導のアタックはリザーブへ")

        // 効果によるライフ減少
        const s2 = game("cp03-domain-effect")
        const gw2 = putOnField(s2, "p1", GW_OSIRIS, 5)
        const brave2 = putOnField(s2, "p1", CP03, 1)
        assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: brave2.instanceId, hostInstanceId: gw2.instanceId }) === null, "創界神オシリスに合体")
        const kodo2 = putOnField(s2, "p1", KODO_SP, 1)
        s2.phase = "attack"
        const res2 = s2.players.p2.reserve
        const tr2 = s2.players.p2.trashCores
        resolveAction(s2, "p1", kodo2, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s2.players.p2.reserve === res2 + 1 && s2.players.p2.trashCores === tr2, "効果で減らしたライフはリザーブへ")

        // ホスト創界神のコア4個以下
        const s3 = game("cp03-domain-4cores")
        const gw3 = putOnField(s3, "p1", GW_OSIRIS, 4)
        const brave3 = putOnField(s3, "p1", CP03, 1)
        assert(handleAction(s3, "p1", { type: "combineBrave", braveInstanceId: brave3.instanceId, hostInstanceId: gw3.instanceId }) === null, "創界神オシリスに合体")
        const attacker3 = putOnField(s3, "p1", KODO_SP, 1)
        s3.phase = "attack"
        const res3 = s3.players.p2.reserve
        const tr3 = s3.players.p2.trashCores
        assert(handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId }) === null, "アタック")
        assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s3.players.p2.reserve === res3 + 1 && s3.players.p2.trashCores === tr3, "コア4個以下はリザーブへ")
    }

    // =========================================================================
    // 4. BS52-RV005 魔導女皇アンブロシウス（F5253-20・F5253-21）
    // =========================================================================
    console.log("=== 4a. BS52-RV005-e1（F5253-20 動く）: アタックによるライフ減少でトラッシュから召喚し黄マジック回収 ===")
    {
        const s = game("rv005-e1-ok")
        s.turnPlayer = "p2"
        s.phase = "attack"
        const oppAtk = putOnField(s, "p2", VANILLA, 1)
        s.players.p1.trashCards.push(RV005, M074)
        s.players.p1.reserve = 10
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RV005), "トラッシュからアンブロシウスが召喚された")
        assert(s.players.p1.hand.includes(M074), "召喚後の後続で黄マジックが手札に戻った")
    }

    console.log("=== 4b. BS52-RV005-e1（F5253-20 動かない・対話あり）: 召喚を辞退すれば黄マジックも戻らない ===")
    {
        const s = game("rv005-e1-decline", true)
        s.turnPlayer = "p2"
        s.phase = "attack"
        const oppAtk = putOnField(s, "p2", VANILLA, 1)
        s.players.p1.trashCards.push(RV005, M074)
        s.players.p1.reserve = 10
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.pendingChoice !== null, "召喚確認が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚しない")
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === RV005), "召喚されていない")
        assert(!s.players.p1.hand.includes(M074) && s.players.p1.trashCards.includes(M074), "黄マジックはトラッシュのまま")
    }

    console.log("=== 4c. BS52-RV005-e2（F5253-21 動く・対話あり・Q8255・Q8256）: アタック宣言時に有償フラッシュ使用→回復 ===")
    {
        const s = game("rv005-e2-ok", true)
        const amb = putOnField(s, "p1", RV005, 2)
        s.players.p1.hand.push(DOUBLE_DRAW)
        s.players.p1.reserve = 6
        const deckBefore = s.players.p1.deck.length
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: amb.instanceId }) === null, "アタック宣言")
        assert(amb.isRested === true, "アタック宣言直後は疲労している")
        // 任意効果の発揮確認 → 発揮する
        assert(s.pendingChoice !== null && s.pendingChoice.options !== undefined, "発揮確認が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "発揮する")
        // カード選択
        assert(s.pendingChoice !== null && Boolean(s.pendingChoice.options?.some((o) => o.includes("ダブルドロー"))), "手札のマジック選択が出る")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ダブルドローを選ぶ")
        // コスト支払い（4コスト）
        assert(s.pendingChoice !== null && s.pendingChoice.effectCostPay !== undefined, "コスト支払い確認が出る（Q8255）")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コストを支払う")
        // ダブルドローのフラッシュ対象選択（アンブロシウス自身）
        if (s.pendingChoice && s.pendingChoice.kind === "target") {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: amb.instanceId }) === null, "フラッシュ対象選択")
        }
        assert(s.players.p1.reserve === 2, `コスト4が支払われた（6 → ${s.players.p1.reserve}）`)
        assert(s.players.p1.deck.length === deckBefore, "メイン効果（2枚ドロー）は発揮していない")
        assert(s.players.p1.trashCards.includes(DOUBLE_DRAW), "使用したマジックはトラッシュにある")
        assert(amb.isRested === false, "フラッシュ効果発揮後にアンブロシウスが回復した")
    }

    console.log("=== 4d. BS52-RV005-e2（F5253-21 動かない）: 辞退・メイン限定マジック・コア不足では回復しない ===")
    {
        // 辞退（発揮しない）
        const s1 = game("rv005-e2-decline", true)
        const amb1 = putOnField(s1, "p1", RV005, 1)
        s1.players.p1.hand.push(DOUBLE_DRAW)
        s1.phase = "attack"
        assert(handleAction(s1, "p1", { type: "attack", instanceId: amb1.instanceId }) === null, "アタック宣言")
        assert(handleAction(s1, "p1", { type: "resolveChoice" }) === null, "使用しない")
        assert(s1.players.p1.hand.includes(DOUBLE_DRAW), "マジックは手札に残る")
        assert(amb1.isRested === true, "使用しなければ回復しない")

        // メイン効果のみのマジックは選べない
        const s2 = game("rv005-e2-main-only")
        const amb2 = putOnField(s2, "p1", RV005, 1)
        s2.players.p1.hand.push(MAIN_ONLY_MAG)
        s2.phase = "attack"
        assert(handleAction(s2, "p1", { type: "attack", instanceId: amb2.instanceId }) === null, "アタック宣言")
        assert(s2.players.p1.hand.includes(MAIN_ONLY_MAG), "メイン限定マジックは使用できない")
        assert(amb2.isRested === true, "使用できないので回復しない")

        // コスト不足（リザーブ0・場のコア1のみ＝維持コア0で1個しか払えないがコスト4）
        const s3 = game("rv005-e2-no-cores")
        const amb3 = putOnField(s3, "p1", RV005, 1)
        s3.players.p1.reserve = 0
        s3.players.p1.hand.push(DOUBLE_DRAW)
        s3.phase = "attack"
        assert(handleAction(s3, "p1", { type: "attack", instanceId: amb3.instanceId }) === null, "アタック宣言")
        assert(s3.players.p1.hand.includes(DOUBLE_DRAW), "コスト不足では使用できない")
        assert(amb3.isRested === true, "コスト不足では回復しない")
    }

    console.log("=== 4e. BS52-RV005-e3（Lv3・重複不可・Q27946）: 黄マジック発揮後に相手ライフ1減、同名2体でも1減・赤マジックでは減らない ===")
    {
        const s = game("rv005-e3")
        putOnField(s, "p1", RV005, 5) // Lv3
        putOnField(s, "p1", RV005, 5) // 同名2体目（重複不可確認）
        const atk = putOnField(s, "p1", VANILLA, 1)
        putOnField(s, "p2", VANILLA, 1)
        s.phase = "attack"
        s.players.p1.hand.push(M074, DOUBLE_DRAW)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        // 非黄マジック（ダブルドロー）では減らない
        const lifeBeforeRed = s.players.p2.life
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 1, timing: "flash" }) === null, "赤マジック使用")
        assert(s.players.p2.life === lifeBeforeRed, "黄以外のマジックではライフは減らない")
        // 黄マジック（ネイチャーメナス）では同名2体でも重複不可で1減
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス2")
        const lifeBefore = s.players.p2.life
        const resBefore = s.players.p2.reserve
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "黄マジック使用")
        assert(s.players.p2.life === lifeBefore - 1, `同名2体でも重複不可でライフ1減（${lifeBefore} → ${s.players.p2.life}）`)
        assert(s.players.p2.reserve === resBefore + 1, "ライフのコア1個がリザーブに置かれた")
    }
} finally {
    for (const id of SYNTHETIC_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2409）")
