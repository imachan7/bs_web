// smoke パート1952（BSC30 u03：BSC30-001/005/014/018/X01 ＋ F30-4/10/13 ＋ Q12118 手札耐性貫通）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { effectiveBp, instanceSymbolColors } from "../../shared/rules"
import { handAccelUseDenial } from "../../shared/rules/accelUse"
import { magicUseRestriction } from "../../shared/rules/magicUse"

const redSymbols = (inst: Parameters<typeof instanceSymbolColors>[0]): number =>
    instanceSymbolColors(inst).filter((c) => c === "red").length

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const C001 = "BSC30-001" // 起導武者ホクシン（赤・コスト5・《煌臨：赤＆コスト2以上》・【煌起導：赤】・Lv2/3アタック時1ドロー）
const C005 = "BSC30-005" // 雷雲鵺（紫・コスト3・メイン中ターン1回マジック/アクセル制限・Lv2相手破壊時手札1枚破棄で疲労残留）
const C014 = "BSC30-014" // 戦国姫 火華（黄・コスト5・《煌臨：黄＆コスト2以上》・【煌起導：黄】・Lv2/3アタック時BP-5000＆BP0破壊）
const C018 = "BSC30-018" // 双銃リボルティーガン（赤・ブレイヴ・コスト5・【装填】・合体条件コスト4以上・【装填】合体時煌臨元追加→皇獣/機獣デッキ上）
const CX01 = "BSC30-X01" // 戦国将軍ジークフリード・魁（赤・コスト8・《煌臨：コスト5以上》・召喚/煌臨時BP15000以下全破壊→残っていればブロックされない＆動的赤シンボル追加）

const BS03_079 = "BS03-079" // 作戦参謀フォクシン（oncePerTurnAll・alsoAccel: false）
const BS04_074 = "BS04-074" // 異合竜ハイドラス（oncePerTurnAll・alsoAccel: false）
const BS11_045 = "BS11-045" // MCギンガー（oncePerTurnAll・alsoAccel: false）
const PENTAGON = "BS14-082" // 五角形の砦（自分の手札は相手の効果を受けない）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const KOUJUU = "BS01-009" // ヴォルク・バブーン（赤・コスト3・皇獣・BP4000）
const YELLOW6 = "BS02-074" // 風船魔人バーバル（黄・コスト6・BP5000）
const RED7 = "X004" // 龍星神ジーク・メテオヴルム（赤・コスト7）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・メインマジック・2ドロー）
const RED_ACCEL_MAIN = "BS37-012" // 庚の加速龍タービュランス（赤・メイン【アクセル】2ドロー）
const PURPLE_ACCEL_FLASH = "BS37-015" // 美麗鬼アラ（紫・フラッシュ【アクセル】1ドロー）
const RED_SBURST_KIDO = "BS32-072" // 赤Sバースト（1ドロー＋【起導】で発動していたら赤シンボル+1）
const YELLOW_SBURST = "BSC30-013" // 戦国姫 凪沙（黄Sバースト・無償召喚）
const BLUE_SBURST = "BSC30-016" // 海賊衆頭領ムラカミキリ（青Sバースト・色不一致用）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・コスト4・Lv3 BP6000）

// テスト用：BP20000 の相手スピリット（BP15000以下破壊に耐える）
const TEST_HIGH_BP = "TEST-BSC30-HIGH-BP"
registerCard({
    cardId: TEST_HIGH_BP,
    name: "テスト高BPスピリット",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 20000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

// テスト用：破壊時に自分の手札から BP1000 のスピリットを派生召喚する相手スピリット（Q12148 検証用）
const TEST_DERIVED_FOE = "TEST-BSC30-DERIVED-FOE"
registerCard({
    cardId: TEST_DERIVED_FOE,
    name: "テスト破壊時派生召喚スピリット",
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
            id: "TEST-BSC30-DERIVED-FOE-e1",
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: {
                type: "summon",
                from: "hand",
                count: 1,
                pick: { cardType: "spirit", color: "red" },
            },
        },
    ],
})

// テスト用：煌臨時に煌臨元が1枚以上あれば2ドローするスピリット（BSC30-018 が『煌臨時』より前に煌臨元を追加することの検証用）
const TEST_KOURIN_ORIGINS_CHECK = "TEST-BSC30-KOURIN-CHECK"
registerCard({
    cardId: TEST_KOURIN_ORIGINS_CHECK,
    name: "テスト煌臨元確認スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["皇獣"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-BSC30-KOURIN-CHECK-e1",
            kind: "kourin",
            kourinKind: "normal",
            from: ["hand"],
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { color: "red" },
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
        {
            id: "TEST-BSC30-KOURIN-CHECK-e2",
            kind: "triggered",
            trigger: "onKourin",
            levels: [1],
            whileKourin: true,
            optional: false,
            action: { type: "draw", count: 2 },
        },
    ],
})

function game(seed: string, interactiveTargets = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactiveTargets
    enableSoulCore(s)
    runTurnStart(s)
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attack(s: GameState, pid: PlayerId, inst: { instanceId: string }): void {
    s.phase = "attack"
    assert(handleAction(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言")
}

function useAccelHand(s: GameState, pid: PlayerId, handIndex: number): string | null {
    const cardId = s.players[pid].hand[handIndex]!
    const entry = getCard(cardId).effects.find((e) => e.kind === "handActivated")
    return handleAction(s, pid, { type: "useHandAbility", handIndex, effectId: entry!.id })
}

console.log("=== 前提: カードデータの機械確認 ===")
{
    assert(getCard(C001).name === "起導武者ホクシン" && getCard(C001).cost === 5, "BSC30-001 確認")
    assert(getCard(C005).name === "雷雲鵺" && getCard(C005).cost === 3, "BSC30-005 確認")
    assert(getCard(C014).name === "戦国姫 火華" && getCard(C014).cost === 5, "BSC30-014 確認")
    assert(getCard(C018).name === "双銃リボルティーガン" && getCard(C018).type === "brave", "BSC30-018 確認")
    assert(getCard(CX01).name === "戦国将軍ジークフリード・魁" && getCard(CX01).cost === 8, "BSC30-X01 確認")
    assert(getCard(BS03_079).name === "作戦参謀フォクシン", "BS03-079 確認")
    assert(getCard(BS04_074).name === "異合竜ハイドラス", "BS04-074 確認")
    assert(getCard(BS11_045).name === "MCギンガー", "BS11-045 確認")
    assert(getCard(PENTAGON).name === "五角形の砦", "BS14-082 確認")
}

console.log("=== 1. BSC30-001 起導武者ホクシン：煌臨・【煌起導：赤】・Q12107/Q12110・Lv2/3アタック時 ===")
{
    // 1a: 《煌臨：赤＆コスト2以上》＋【煌起導：赤】（赤Sバースト発動・既にセット済みでも再セット可 Q12110・【起導】ボーナスは発揮しない Q12107）
    const s = game("bsc30-001-koukidou", true)
    const host = put(s, "p1", KOUJUU, 2) // 赤・コスト3
    placeBurst(s, "p1", RED_SBURST_KIDO)
    s.players.p1.burstSet = true // このターンすでにバーストをセット済み（Q12110）
    s.players.p1.hand = [C001, YELLOW_SBURST]
    const deckBefore = s.players.p1.deck.length

    attack(s, "p1", host)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "ホクシンを手札から煌臨")

    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.options) {
            // フラッシュ効果の支払いは見送り、セットは選ぶ
            const opt =
                pc.options.find((o) => o.includes("セット")) ??
                pc.options.find((o) => o.includes("支払わない") || o.includes("しない")) ??
                pc.options[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択「${opt}」`)
        } else if (pc.kind === "card" && pc.cardIndices?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "セットするバーストを選ぶ")
        } else break
    }
    assert(host.cardId === C001, "ホクシンが重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]をトラッシュに置いた")
    assert(s.players.p1.deck.length === deckBefore - 1, "赤Sバースト（BS32-072）の1ドローが発動した")
    assert(redSymbols(host) === 1, "Q12107: 【煌起導】は【起導】ではないため、赤シンボル追加は発揮しない")
    assert(s.players.p1.burst === YELLOW_SBURST, "Q12110: このターン既にセット済みでもバースト発動後にセットできる")

    // 1b: 青のSバースト（色不一致）には【煌起導：赤】が反応しない
    const sWrong = game("bsc30-001-wrong-color")
    const hostW = put(sWrong, "p1", KOUJUU, 2)
    placeBurst(sWrong, "p1", BLUE_SBURST)
    sWrong.players.p1.hand = [C001]
    attack(sWrong, "p1", hostW)
    assert(handleAction(sWrong, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sWrong, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostW.instanceId }) === null, "煌臨")
    assert(sWrong.players.p1.burst === BLUE_SBURST, "青Sバーストは【煌起導：赤】で発動しない")

    // 1c: コスト1の赤スピリットには《煌臨：赤＆コスト2以上》できない
    const sLow = game("bsc30-001-low-cost")
    const low = put(sLow, "p1", RED1, 1)
    sLow.players.p1.hand = [C001]
    attack(sLow, "p1", low)
    assert(handleAction(sLow, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sLow, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "コスト1には煌臨不可")

    // 1d: Lv2/3アタック時1ドロー（Lv1では発揮しない）
    const sAtk = game("bsc30-001-atk")
    const lv1 = put(sAtk, "p1", C001, 1)
    const lv2 = put(sAtk, "p1", C001, 3)
    const h0 = sAtk.players.p1.hand.length
    attack(sAtk, "p1", lv1)
    assert(sAtk.players.p1.hand.length === h0, "Lv1アタック時はドローしない")
    sAtk.battle = null
    attack(sAtk, "p1", lv2)
    assert(sAtk.players.p1.hand.length === h0 + 1, "Lv2アタック時は1枚ドローする")
}

console.log("=== 2. BSC30-014 戦国姫 火華：煌臨・【煌起導：黄】・Lv2/3アタック時BP-5000＆BP0破壊 ===")
{
    // 2a: 《煌臨：黄＆コスト2以上》＋【煌起導：黄】
    const s = game("bsc30-014-koukidou", true)
    const host = put(s, "p1", YELLOW6, 2)
    placeBurst(s, "p1", YELLOW_SBURST)
    s.players.p1.hand = [C014, BLUE_SBURST]
    attack(s, "p1", host)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "火華を手札から煌臨")
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.options) {
            const opt = pc.options.find((o) => o.includes("セット")) ?? pc.options[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択「${opt}」`)
        } else if (pc.kind === "card" && pc.cardIndices?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "セットするバーストを選ぶ")
        } else break
    }
    assert(host.cardId === C014, "火華が重なった")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === YELLOW_SBURST), "黄Sバースト（戦国姫 凪沙）が発動し召喚された")
    assert(s.players.p1.burst === BLUE_SBURST, "発動後に手札のバーストをセットできた")

    // 2b: Lv2/3アタック時 BP-5000 → BP0になったら破壊、BP残れば生存、Lv1は不発
    const sAtk = game("bsc30-014-atk", true)
    const lv1 = put(sAtk, "p1", C014, 1)
    const lv2 = put(sAtk, "p1", C014, 2)
    const foe4k = put(sAtk, "p2", KOUJUU, 1) // BP4000
    const foe20k = put(sAtk, "p2", TEST_HIGH_BP, 1) // BP20000

    attack(sAtk, "p1", lv1)
    assert(sAtk.pendingChoice === null && effectiveBp(sAtk, "p2", foe4k) === 4000, "Lv1アタック時はBPマイナス不発")
    sAtk.battle = null

    attack(sAtk, "p1", lv2)
    assert(sAtk.pendingChoice !== null, "Lv2アタック時は対象選択が出る")
    assert(handleAction(sAtk, "p1", { type: "resolveChoice", instanceId: foe4k.instanceId }) === null, "BP4000の相手を選ぶ")
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === foe4k.instanceId), "BP-5000でBP0になったスピリットを破壊した")

    sAtk.battle = null
    lv2.isRested = false
    attack(sAtk, "p1", lv2)
    assert(sAtk.pendingChoice === null, "候補が1体なので自動選択")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === foe20k.instanceId), "BP0にならなかった相手は破壊されない")
    assert(effectiveBp(sAtk, "p2", foe20k) === 15000, "BP20000→15000に減少している")
}

console.log("=== 3. BSC30-005 雷雲鵺 ＋ F30-4 ＋ Q12118（手札耐性貫通・既存3枚含む） ===")
{
    // 3a: メイン中 マジック→アクセル が拒否される（サーバー＋共有判定）
    const sMA = game("bsc30-005-magic-then-accel")
    put(sMA, "p2", C005, 1)
    sMA.phase = "main"
    sMA.players.p1.hand = [DOUBLE_DRAW, RED_ACCEL_MAIN]
    assert(handleAction(sMA, "p1", { type: "castMagic", handIndex: 0 }) === null, "1回目: マジック使用成功")
    assert(handAccelUseDenial(sMA, "p1", getCard(RED_ACCEL_MAIN)) !== null, "共有判定: マジック後はアクセル不可")
    assert(useAccelHand(sMA, "p1", 0) !== null, "サーバー判定: マジック後のアクセルが拒否される")

    // 3b: メイン中 アクセル→マジック が拒否される
    const sAM = game("bsc30-005-accel-then-magic")
    put(sAM, "p2", C005, 1)
    sAM.phase = "main"
    sAM.players.p1.hand = [RED_ACCEL_MAIN, DOUBLE_DRAW]
    assert(useAccelHand(sAM, "p1", 0) === null, "1回目: アクセル使用成功")
    assert(magicUseRestriction(sAM, "p1", getCard(DOUBLE_DRAW), "main", undefined, true) !== null, "共有判定: アクセル後はマジック不可")
    assert(handleAction(sAM, "p1", { type: "castMagic", handIndex: 0 }) !== null, "サーバー判定: アクセル後のマジックが拒否される")

    // 3c: メイン中 アクセル→アクセル が拒否される（Q12119）
    const sAA = game("bsc30-005-accel-then-accel")
    put(sAA, "p1", C005, 1) // 自分の雷雲鵺でも「お互い」に効く
    sAA.phase = "main"
    sAA.players.p1.hand = [RED_ACCEL_MAIN, PURPLE_ACCEL_FLASH]
    assert(useAccelHand(sAA, "p1", 0) === null, "1回目: アクセル使用成功")
    assert(useAccelHand(sAA, "p1", 0) !== null, "Q12119: 2回目のアクセルが拒否される")

    // 3d: アタックステップ中は制限が掛からない（phase: "main" 限定）
    const sAtk = game("bsc30-005-attack-step")
    put(sAtk, "p2", C005, 1)
    const atk = put(sAtk, "p1", RED1, 1)
    sAtk.players.p1.hand = [PURPLE_ACCEL_FLASH, PURPLE_ACCEL_FLASH]
    attack(sAtk, "p1", atk)
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null, "p2パス")
    assert(useAccelHand(sAtk, "p1", 0) === null, "アタックステップ1回目アクセル成功")
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null, "p2パス")
    assert(useAccelHand(sAtk, "p1", 0) === null, "アタックステップ中は2回目アクセルも使用可能")

    // 3e: Q12118 手札耐性（五角形の砦）があっても 雷雲鵺・フォクシン・ハイドラス・MCギンガー のターン1回制限は貫通する
    for (const [label, cardId, checkAccel] of [
        ["BSC30-005 雷雲鵺", C005, true],
        ["BS03-079 フォクシン", BS03_079, false],
        ["BS04-074 ハイドラス", BS04_074, false],
        ["BS11-045 MCギンガー", BS11_045, false],
    ] as const) {
        const sQ = game(`q12118-${cardId}`)
        put(sQ, "p1", PENTAGON, 0) // p1 の手札は相手の効果を受けない
        put(sQ, "p2", cardId, getCard(cardId).levels[0]!.cores) // 相手側のターン1回制限（Lv1）
        sQ.phase = "main"
        sQ.players.p1.hand = [DOUBLE_DRAW, DOUBLE_DRAW, RED_ACCEL_MAIN]
        assert(handleAction(sQ, "p1", { type: "castMagic", handIndex: 0 }) === null, `${label}: 1回目マジック使用`)
        assert(magicUseRestriction(sQ, "p1", getCard(DOUBLE_DRAW), "main", undefined, true) !== null, `Q12118(${label}): 共有判定で手札耐性を貫通して2回目マジック不可`)
        assert(handleAction(sQ, "p1", { type: "castMagic", handIndex: 0 }) !== null, `Q12118(${label}): サーバー判定で手札耐性を貫通して2回目マジック拒否`)
        if (checkAccel) {
            assert(useAccelHand(sQ, "p1", 1) !== null, `Q12118(${label}): 手札耐性を貫通してアクセルも拒否`)
        } else {
            // 既存3枚は alsoAccel: false なのでマジック使用後でもアクセルは使える
            assert(useAccelHand(sQ, "p1", 1) === null, `${label}(alsoAccel:false): マジック使用後でもアクセルは制限しない`)
        }
    }

    // 3f: Q27865 場に継続配置されているマジックは使用回数に数えない
    const sField = game("bsc30-005-q27865")
    put(sField, "p2", C005, 1)
    sField.players.p1.field.magics.push(createInstance(DOUBLE_DRAW, sField.turn - 1, 0))
    sField.phase = "main"
    sField.players.p1.hand = [DOUBLE_DRAW]
    assert(sField.magicUsedThisTurn.p1 === 0, "Q27865: 場に残るマジックは使用回数0のまま")
    assert(handleAction(sField, "p1", { type: "castMagic", handIndex: 0 }) === null, "Q27865: 1回目のマジック使用は可能")

    // 3g: Lv2 相手による破壊時に手札1枚破棄で疲労状態でフィールドに残る（Lv1・手札0・自分による破壊は残らない）
    const sRev = game("bsc30-005-revive", true)
    const nueLv2 = put(sRev, "p1", C005, 3) // Lv2
    sRev.players.p1.hand = [RED1]
    destroySpirit(sRev, "p1", nueLv2.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p2" })
    assert(sRev.pendingChoice !== null, "Lv2相手破壊時に残留の任意確認が出る")
    const yesOpt = sRev.pendingChoice!.options?.find((o) => o.includes("残る") || o.includes("破棄") || o.includes("発揮")) ?? sRev.pendingChoice!.options![0]!
    assert(handleAction(sRev, "p1", { type: "resolveChoice", option: yesOpt }) === null, "手札を破棄して残るを選ぶ")
    if (sRev.pendingChoice?.kind === "card" && sRev.pendingChoice.cardIndices?.length) {
        assert(handleAction(sRev, "p1", { type: "resolveChoice", cardIndex: sRev.pendingChoice.cardIndices[0]! }) === null, "破棄する手札を選ぶ")
    }
    assert(sRev.players.p1.field.spirits.some((x) => x.instanceId === nueLv2.instanceId) && nueLv2.isRested, "疲労状態でフィールドに残った")
    assert(sRev.players.p1.trashCards.includes(RED1), "手札1枚が破棄された")

    // Lv1 は残らない
    const sLv1 = game("bsc30-005-lv1")
    const nueLv1 = put(sLv1, "p1", C005, 1)
    sLv1.players.p1.hand = [RED1]
    destroySpirit(sLv1, "p1", nueLv1.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p2" })
    assert(!sLv1.players.p1.field.spirits.some((x) => x.instanceId === nueLv1.instanceId), "Lv1は破壊時に残れない")

    // 自分の効果による破壊は残らない
    const sOwn = game("bsc30-005-own-destroy")
    const nueOwn = put(sOwn, "p1", C005, 3)
    sOwn.players.p1.hand = [RED1]
    destroySpirit(sOwn, "p1", nueOwn.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p1" })
    assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === nueOwn.instanceId), "自分による破壊では残れない")
}

console.log("=== 4. BSC30-018 双銃リボルティーガン ＋ F30-10（ownSoutenCombined） ===")
{
    // 4a: スピリット状態の 018 に《煌臨》→【装填】で合体→ownSoutenCombined が『煌臨時』より前に解決し、手札の赤スピリットを煌臨元追加→皇獣をデッキ上へ戻す
    const s = game("bsc30-018-souten", true)
    const gun = put(s, "p1", C018, 1) // スピリット状態のブレイヴ（赤・コスト5）
    const beast = put(s, "p1", KOUJUU, 1) // 戻す候補の皇獣スピリット
    s.players.p1.hand = [TEST_KOURIN_ORIGINS_CHECK, RED1] // RED1 を煌臨元に追加する
    const deckBefore = s.players.p1.deck.length

    attack(s, "p1", beast)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gun.instanceId }) === null, "018に煌臨")

    // 1) 【装填】で合体するか選ぶ
    assert(s.pendingChoice !== null && Boolean(s.pendingChoice.options?.some((o) => o.includes("合体する"))), "【装填】の合体確認が出る")
    const combineOpt = s.pendingChoice!.options!.find((o) => o.includes("合体する"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: combineOpt }) === null, "【装填】で合体する")

    // 2) ownSoutenCombined（BSC30-018-e3）が『煌臨時』より先に解決：手札の赤スピリットを煌臨元に追加→皇獣をデッキの上に戻す
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "card" && pc.cardIndices?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "手札の赤スピリットを煌臨元に追加")
        } else if (pc.candidates?.includes(beast.instanceId)) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: beast.instanceId }) === null, "皇獣スピリットをデッキの上に戻す")
        } else if (pc.options) {
            const opt = pc.options.find((o) => !o.includes("しない") && !o.includes("戻さない")) ?? pc.options[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択「${opt}」`)
        } else break
    }

    assert(gun.cardId === TEST_KOURIN_ORIGINS_CHECK, "煌臨先が重なった")
    assert((gun.braveRefs?.length ?? 0) === 1 && s.players.p1.field.combinedBraves.some((b) => b.cardId === C018), "【装填】で018が合体した")
    assert(Boolean(gun.kourinOrigins?.includes(RED1)), "手札の赤スピリット（RED1）が煌臨元カードとして追加された")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === beast.instanceId) && s.players.p1.deck[0] === KOUJUU, "系統：「皇獣」スピリットをデッキの上に戻した")
    // テストカードの『煌臨時』は selfKourinOriginAtLeast: 1 で2ドロー。
    // 018が【装填】で合体して煌臨元が空になった後、ownSoutenCombined で RED1 を追加してから『煌臨時』が走ったからこそ2ドローしている！
    // deckBefore + 1（KOUJUU をデッキ上へ戻した） - 2（煌臨時2ドロー） = deckBefore - 1
    assert(s.players.p1.deck.length === deckBefore - 1, "ownSoutenCombined が『煌臨時』より先に解決し、追加した煌臨元を参照して2ドローした")

    // 4b: 【装填】で「合体しない」を選んだときは ownSoutenCombined が発火しない
    const sDecline = game("bsc30-018-decline", true)
    const gunD = put(sDecline, "p1", C018, 1)
    const beastD = put(sDecline, "p1", KOUJUU, 1)
    sDecline.players.p1.hand = [TEST_KOURIN_ORIGINS_CHECK, RED1]
    attack(sDecline, "p1", beastD)
    assert(handleAction(sDecline, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sDecline, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gunD.instanceId }) === null, "018に煌臨")
    const noOpt = sDecline.pendingChoice!.options!.find((o) => o.includes("しない"))!
    assert(handleAction(sDecline, "p1", { type: "resolveChoice", option: noOpt }) === null, "【装填】で合体しない")
    assert(sDecline.pendingChoice === null, "合体しないときは018-e3は発火しない")
    assert(sDecline.players.p1.hand.includes(RED1), "手札のRED1は動いていない")
    assert(Boolean(gunD.kourinOrigins?.includes(C018)), "018は煌臨元のまま残っている")

    // 4c: メインステップの通常合体では ownSoutenCombined が発火しない
    const sNormal = game("bsc30-018-normal-combine")
    const gunN = put(sNormal, "p1", C018, 1)
    const hostN = put(sNormal, "p1", RED7, 2)
    sNormal.phase = "main"
    sNormal.players.p1.hand = [RED1]
    assert(handleAction(sNormal, "p1", { type: "combineBrave", braveInstanceId: gunN.instanceId, hostInstanceId: hostN.instanceId }) === null, "通常合体")
    assert(sNormal.players.p1.hand.includes(RED1) && (hostN.kourinOrigins?.length ?? 0) === 0, "通常合体では ownSoutenCombined は発火しない")
}

console.log("=== 5. BSC30-X01 戦国将軍ジークフリード・魁 ＋ F30-13（symbolAdd.liveCounter） ===")
{
    // 5a: 召喚時（onSummon）BP15000以下のスピリット＆アルティメットを全破壊し、破壊後0体ならブロックされない＆赤シンボル追加はどちらも発揮しない（Q12151）
    const sZero = game("bsc30-x01-q12151")
    put(sZero, "p2", RED1, 1) // BP1000 → 破壊
    put(sZero, "p2", ULT, 1) // Lv3 BP15000 → 破壊
    const high = put(sZero, "p2", TEST_HIGH_BP, 1) // BP20000 → 生存（15000以下ではない）
    sZero.phase = "main"
    sZero.players.p1.hand = [CX01]
    assert(handleAction(sZero, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ジークフリード・魁を召喚")
    const kaiZero = sZero.players.p1.field.spirits.find((x) => x.cardId === CX01)!
    assert(sZero.players.p2.field.spirits.length === 1 && sZero.players.p2.field.spirits[0]!.instanceId === high.instanceId, "BP15000以下の相手スピリットを破壊し、BP20000は残った")
    assert(sZero.players.p2.field.ultimates.length === 0, "BP15000以下の相手アルティメットも破壊した")
    assert(redSymbols(kaiZero) === 2, "Q12151: 発揮後BP15000以下が0体なら赤シンボルは元の2のまま")
    // 後から BP15000 以下の相手スピリットを出しても、どちらも発揮していない（Q12151）
    const lateFoe = put(sZero, "p2", RED1, 1)
    assert(redSymbols(kaiZero) === 2, "Q12151: 後からBP15000以下が増えてもシンボル追加は発揮しない")
    attack(sZero, "p1", kaiZero)
    assert(handleAction(sZero, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sZero, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sZero, "p2", { type: "block", instanceId: lateFoe.instanceId }) === null, "Q12151: ブロックされない効果も発揮していないためブロック可能")

    // 5b: 煌臨時（onKourin）破壊の派生で BP15000 以下の相手スピリットが召喚された（Q12148）
    // → ブロックされない＆赤シンボル+1 → 相手が増えて2体になると+2（Q12150）→ 0体になると追加分0だがブロックされないは残る（Q12149）
    const sLive = game("bsc30-x01-live")
    const host = put(sLive, "p1", RED7, 2) // コスト7（《煌臨：コスト5以上》対象）
    const derivedFoe = put(sLive, "p2", TEST_DERIVED_FOE, 1) // BP3000 → 破壊時に手札の RED1 を派生召喚
    const highBlocker = put(sLive, "p2", TEST_HIGH_BP, 1) // BP20000（ブロッカー検証用）
    sLive.players.p2.hand = [RED1]
    sLive.players.p1.hand = [CX01]

    attack(sLive, "p1", host)
    assert(handleAction(sLive, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sLive, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "ジークフリード・魁を煌臨")
    assert(host.cardId === CX01, "ジークフリード・魁が重なった")
    assert(!sLive.players.p2.field.spirits.some((x) => x.instanceId === derivedFoe.instanceId), "元の相手スピリットは破壊された")
    const spawned = sLive.players.p2.field.spirits.find((x) => x.cardId === RED1)
    assert(spawned !== undefined, "Q12148: 破壊の派生効果で BP1000 の相手スピリットが召喚された")
    assert(redSymbols(host) === 3, "Q12148: 派生召喚の1体を数えて赤シンボルが 2+1=3 になる")

    // Q12150: BP15000 以下の相手が1体→2体に増えると赤シンボルが 2+2=4 に増える
    const extraFoe = put(sLive, "p2", KOUJUU, 1) // BP4000
    assert(redSymbols(host) === 4, "Q12150: BP15000以下が2体に増えると赤シンボルが 2+2=4 に動的更新される")

    // Q12149: BP15000 以下の相手が2体→0体に減ると追加シンボルは0（元2）に戻るが、ブロックされない効果は残る
    destroySpirit(sLive, "p2", spawned!.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p1" })
    destroySpirit(sLive, "p2", extraFoe.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p1" })
    refreshLevelAsOverrides(sLive)
    assert(redSymbols(host) === 2, "Q12149: BP15000以下が0体になると追加シンボルは0（元の2）に戻る")
    assert(handleAction(sLive, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sLive, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sLive, "p2", { type: "block", instanceId: highBlocker.instanceId }) !== null, "Q12149: 0体になってもブロックされない効果は残っておりBP20000でもブロックできない")

    // ターン終了で両方消える
    endTurn(sLive)
    assert(redSymbols(host) === 2, "ターン終了後は元のシンボル2のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1952）")
