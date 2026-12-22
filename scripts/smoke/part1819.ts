// smoke パート1819（BSC25 u02：BSC25-003・008・011〜015・017。F1 既存組み合わせ・F2 killerIsSelf＋killerFilter(excludeSelf) 分割）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { instHasColor } from "../../shared/rules"
import type { CardData } from "../../server/src/type"

const ANDALUSIA = "BSC25-003" // 丙の黒皇馬アンダルーシャ（赤・コスト4・皇獣）
const PEACEMAKER = "BSC25-008" // 泰平龍ピースメーカー（赤・コスト6・古竜）
const RHINORA = "BSC25-011" // 蛇司祭ライノラ（紫・コスト2・死竜/妖蛇）
const SHIENWANI = "BSC25-012" // 紫煙鰐（紫・コスト3・霊獣）
const ESCUDA = "BSC25-013" // 骨門番エスクーダ（紫・コスト4・無魔）
const LANCEA = "BSC25-014" // 骨門番ランケア（紫・コスト4・無魔）
const DESPERIA = "BSC25-015" // 聖魔デスペリア（紫・コスト5・夜族）
const SHIBATA = "BSC25-017" // 双璧武者シバタ・ガーディアン（紫・コスト5・魔影）
const DINO_BRAVE = "BSC25-033" // 恐竜魔神（赤・コスト6・ブレイヴ・コスト4以上合体）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 同弾の未実装相方カードとテスト用マジック（後始末で削除）
const TEST_LIPIZZANER = "TEST-1819-LIPIZZANER"
const TEST_WARMONGER = "TEST-1819-WARMONGER"
const TEST_ESPERANZA = "TEST-1819-ESPERANZA"
const TEST_SAKUMA = "TEST-1819-SAKUMA"
const TEST_BP3K_MAGIC = "TEST-1819-BP3K"
const TEST_BP7K = "TEST-1819-BP7K"
const TEST_PM_AS_WM = "TEST-1819-PM-AS-WM"

const baseSpirit = getCard(VANILLA)
CARD_DB.set(TEST_LIPIZZANER, {
    ...baseSpirit,
    cardId: TEST_LIPIZZANER,
    name: "丙の白皇馬リピッツナー",
    cost: 7,
    family: ["十冠", "皇獣"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    effects: [],
} as CardData)
CARD_DB.set(TEST_WARMONGER, {
    ...baseSpirit,
    cardId: TEST_WARMONGER,
    name: "大戦龍ウォーモンガー",
    cost: 7,
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    effects: [],
} as CardData)
CARD_DB.set(TEST_ESPERANZA, {
    ...baseSpirit,
    cardId: TEST_ESPERANZA,
    name: "聖魔エスペランサ",
    colors: ["purple"],
    cost: 5,
    family: ["夜族"],
    symbol: ["purple"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    effects: [],
} as CardData)
CARD_DB.set(TEST_SAKUMA, {
    ...baseSpirit,
    cardId: TEST_SAKUMA,
    name: "双璧武者サクマ・ガーディアン",
    colors: ["purple"],
    cost: 5,
    family: ["魔影"],
    symbol: ["purple"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    effects: [],
} as CardData)
CARD_DB.set(TEST_BP3K_MAGIC, {
    ...getCard("BS01-118"),
    cardId: TEST_BP3K_MAGIC,
    name: "テストBP3000破壊",
    colors: ["red"],
    cost: 1,
    reduction: [],
    effects: [{ id: "TEST-1819-BP3K-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1, filter: { maxBp: 3000 } } }],
} as CardData)
CARD_DB.set(TEST_BP7K, {
    ...baseSpirit,
    cardId: TEST_BP7K,
    name: "テストBP7000",
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    effects: [],
} as CardData)
CARD_DB.set(TEST_PM_AS_WM, {
    ...getCard(PEACEMAKER),
    cardId: TEST_PM_AS_WM,
    name: "大戦龍ウォーモンガー",
} as CardData)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ANDALUSIA).name === "丙の黒皇馬アンダルーシャ" && getCard(ANDALUSIA).cost === 4, "BSC25-003はアンダルーシャ")
    assert(getCard(PEACEMAKER).name === "泰平龍ピースメーカー" && getCard(PEACEMAKER).cost === 6, "BSC25-008はピースメーカー")
    assert(getCard(RHINORA).name === "蛇司祭ライノラ" && getCard(RHINORA).cost === 2, "BSC25-011はライノラ")
    assert(getCard(SHIENWANI).name === "紫煙鰐" && getCard(SHIENWANI).cost === 3, "BSC25-012は紫煙鰐")
    assert(getCard(ESCUDA).name === "骨門番エスクーダ" && getCard(ESCUDA).cost === 4, "BSC25-013はエスクーダ")
    assert(getCard(LANCEA).name === "骨門番ランケア" && getCard(LANCEA).cost === 4, "BSC25-014はランケア")
    assert(getCard(DESPERIA).name === "聖魔デスペリア" && getCard(DESPERIA).cost === 5, "BSC25-015はデスペリア")
    assert(getCard(SHIBATA).name === "双璧武者シバタ・ガーディアン" && getCard(SHIBATA).cost === 5, "BSC25-017はシバタ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttack(s: GameState): void {
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.battle = null
}

function answerAutoSummonCores(s: GameState): void {
    while (s.pendingChoice && s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0 && s.pendingChoice.prompt.includes("コア")) {
        const pid = s.pendingChoice.pid
        handleAction(s, pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
}

try {
    console.log("=== 1. BSC25-003-e1（F1 既存組み合わせ：リピッツナー無償召喚／断って手札／無し） ===")
    {
        // 1a: 対話ありでリピッツナーを無償召喚 → 手札は増えず残り2枚破棄
        const s = game("bsc25-003-summon", true)
        const a = put(s, "p1", ANDALUSIA, 1)
        s.players.p1.hand = []
        s.players.p1.deck = [TEST_LIPIZZANER, ANDALUSIA, VANILLA, VANILLA]
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: a.instanceId })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, "003-1a: オープン発動確認が出る")
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "003-1a: リピッツナー無償召喚の選択が出る")
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        answerAutoSummonCores(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_LIPIZZANER), "003-1a: リピッツナーが無償召喚された")
        assert(s.players.p1.hand.length === 0, "003-1a: 召喚を選んだので手札には加わらない")
        assert(s.players.p1.trashCards.length === 2, "003-1a: 残り2枚が破棄された")
    }
    {
        // 1b: 対話ありでリピッツナー無償召喚を断る → 皇獣1枚を手札に加え残り2枚破棄
        const s = game("bsc25-003-decline", true)
        const a = put(s, "p1", ANDALUSIA, 1)
        s.players.p1.hand = []
        s.players.p1.deck = [TEST_LIPIZZANER, ANDALUSIA, VANILLA, VANILLA]
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: a.instanceId })
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "003-1b: リピッツナー召喚選択はスキップ可")
        handleAction(s, "p1", { type: "resolveChoice" }) // スキップ（召喚しない）
        assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal" && (s.pendingChoice.cardIndices?.length ?? 0) === 2, "003-1b: 断ったので皇獣2枚から手札に加える選択が出る")
        const nonLipIdx = s.pendingChoice!.cardIndices!.find((i) => s.revealedCards!.cardIds[i] === ANDALUSIA)!
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: nonLipIdx })
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_LIPIZZANER), "003-1b: リピッツナーは召喚されていない")
        assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ANDALUSIA, "003-1b: 選んだ皇獣1枚が手札に加わった")
        assert(s.players.p1.trashCards.length === 2, "003-1b: 残り2枚が破棄された")
    }
    {
        // 1c: 動かない場面（公開3枚にリピッツナー無し）→ 召喚選択は出ず皇獣1枚を手札へ
        const s = game("bsc25-003-no-lip", true)
        const a = put(s, "p1", ANDALUSIA, 1)
        s.players.p1.hand = []
        s.players.p1.deck = [ANDALUSIA, VANILLA, VANILLA, VANILLA]
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: a.instanceId })
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.pendingChoice === null, "003-1c: リピッツナー無しかつ皇獣1枚なので追加選択なしで解決")
        assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ANDALUSIA, "003-1c: 皇獣1枚が手札に加わった")
        assert(s.players.p1.trashCards.length === 2, "003-1c: 残り2枚が破棄された")
    }

    console.log("=== 2. BSC25-003-e2（マジックのBP破壊上限+5000） ===")
    {
        const s = game("bsc25-003-e2")
        put(s, "p1", ANDALUSIA, 2) // Lv2
        const enemy = put(s, "p2", TEST_BP7K, 1)
        s.players.p1.hand = [TEST_BP3K_MAGIC]
        s.phase = "main"
        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "003-2: BP3000破壊マジックの上限が+5000されBP7000を破壊")
    }

    console.log("=== 3. BSC25-008-e1（ライフ減少置換で古竜無償召喚） ===")
    {
        const s = game("bsc25-008-e1")
        const pm = put(s, "p1", PEACEMAKER, 1)
        s.players.p1.hand = [TEST_WARMONGER]
        const lifeBefore = s.players.p2.life
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: pm.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === lifeBefore, "008-1: かわりに召喚を選んだので相手ライフは減らない")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_WARMONGER), "008-1: 手札の古竜が無償召喚された")
    }

    console.log("=== 4. BSC25-008-e2・e3（F2 2節分割：自身破壊／ウォーモンガー破壊／別個体不発） ===")
    {
        // 4a: 動く場面（このスピリット自身がバトルで破壊 → 1回だけ古竜回復）
        const s = game("bsc25-008-self-kill")
        const pm = put(s, "p1", PEACEMAKER, 2) // Lv2 BP10000
        const rested1 = put(s, "p1", TEST_WARMONGER, 1)
        const rested2 = put(s, "p1", TEST_WARMONGER, 1)
        rested1.isRested = true
        rested2.isRested = true
        const blocker = put(s, "p2", VANILLA, 1) // BP1000
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: pm.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        const refreshedCount = [pm, rested1, rested2].filter((sp) => !sp.isRested).length
        assert(refreshedCount === 1, `008-2a: 自身のバトル破壊で古竜がちょうど1体回復（実際=${refreshedCount}）`)
    }
    {
        // 4b: 動く場面（ウォーモンガーがバトルで破壊 → e3 で古竜回復）
        const s = game("bsc25-008-wm-kill")
        put(s, "p1", PEACEMAKER, 2) // Lv2
        const wm = put(s, "p1", TEST_WARMONGER, 1) // BP8000
        const rested = put(s, "p1", PEACEMAKER, 1)
        rested.isRested = true
        const blocker = put(s, "p2", VANILLA, 1)
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: wm.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(!wm.isRested || !rested.isRested, "008-2b: 大戦龍ウォーモンガーのバトル破壊で古竜が回復")
    }
    {
        // 4c: 動かない場面（別個体のピースメーカーが破壊 → Lv2 ピースメーカーの効果は発火しない）
        const s = game("bsc25-008-other-pm-kill")
        const lv2Pm = put(s, "p1", PEACEMAKER, 2) // Lv2（待機側）
        const lv1Pm = put(s, "p1", PEACEMAKER, 1) // Lv1（別個体。自身が破壊役だがLv1なので不発）
        lv2Pm.isRested = true
        const blocker = put(s, "p2", VANILLA, 1)
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: lv1Pm.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(lv2Pm.isRested === true && lv1Pm.isRested === true, "008-2c: 別個体のピースメーカーが破壊しても Lv2 ピースメーカーは発火しない")
    }
    {
        // 4d: 2回発火防止（excludeSelf の検証）：自身が大戦龍ウォーモンガー同名でも同じ破壊で1回だけ回復
        const s = game("bsc25-008-no-double")
        const pmAsWm = put(s, "p1", TEST_PM_AS_WM, 2) // Lv2
        const r1 = put(s, "p1", TEST_WARMONGER, 1)
        const r2 = put(s, "p1", TEST_WARMONGER, 1)
        r1.isRested = true
        r2.isRested = true
        const blocker = put(s, "p2", VANILLA, 1)
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: pmAsWm.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        const refreshedCount = [pmAsWm, r1, r2].filter((sp) => !sp.isRested).length
        assert(refreshedCount === 1, `008-2d: 同名になっても excludeSelf により1回だけ回復（実際=${refreshedCount}）`)
    }

    console.log("=== 5. BSC25-011-e1（召喚時：死竜破棄で1ドロー） ===")
    {
        const s = game("bsc25-011")
        s.players.p1.hand = [RHINORA, RHINORA]
        const deckBefore = s.players.p1.deck.length
        s.phase = "main"
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.trashCards.includes(RHINORA), "011-1: 手札の死竜1枚を破棄した")
        assert(s.players.p1.deck.length === deckBefore - 1, "011-1: デッキから1枚ドローした")
    }

    console.log("=== 6. BSC25-012-e1（自分のエンドステップ：夜族/霊獣回収） ===")
    {
        const s = game("bsc25-012")
        put(s, "p1", SHIENWANI, 1)
        s.players.p1.trashCards = [DESPERIA] // 夜族
        s.players.p1.hand = []
        s.phase = "attack"
        handleAction(s, "p1", { type: "endTurn" })
        assert(s.players.p1.hand.includes(DESPERIA), "012-1: エンドステップでトラッシュの夜族スピリットを手札に戻した")
    }

    console.log("=== 7. BSC25-013-e1（骨門番すべてが相手の効果破壊で疲労状態で残る） ===")
    {
        const s = game("bsc25-013")
        const esc = put(s, "p1", ESCUDA, 1)
        const lan = put(s, "p1", LANCEA, 1)
        destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: esc.instanceId }, { pid: "p1", instanceId: lan.instanceId }], { sourcePid: "p2", sourceType: "magic" })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === esc.instanceId && sp.isRested), "013-1: 骨門番エスクーダが疲労状態で残る")
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === lan.instanceId && sp.isRested), "013-1: 骨門番ランケアも同時に疲労状態で残る")
    }

    console.log("=== 8. BSC25-014-e1（アタック時コア1除去＋ソウルコアありでエスクーダ無償召喚） ===")
    {
        // ソウルコアあり（相手スピリットにもソウルコアあり）
        const s = game("bsc25-014-soul")
        enableSoulCore(s)
        const lan = put(s, "p1", LANCEA, 1)
        s.players.p1.soulCore = { zone: "instance", instanceId: lan.instanceId }
        lan.soulCoreOn = true
        s.players.p1.trashCards = [ESCUDA]
        const enemy = put(s, "p2", VANILLA, 2)
        s.players.p2.soulCore = { zone: "instance", instanceId: enemy.instanceId }
        enemy.soulCoreOn = true
        const oppReserveBefore = s.players.p2.reserve
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: lan.instanceId })
        assert(s.players.p2.reserve === oppReserveBefore + 1, "014-1a: 相手スピリットからコア1個をリザーブへ")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ESCUDA), "014-1a: ソウルコアありでトラッシュのエスクーダを無償召喚")
    }
    {
        // ソウルコアなし
        const s = game("bsc25-014-nosoul")
        enableSoulCore(s)
        const lan = put(s, "p1", LANCEA, 1)
        s.players.p1.trashCards = [ESCUDA]
        put(s, "p2", VANILLA, 2)
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: lan.instanceId })
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === ESCUDA), "014-1b: ソウルコアなしではエスクーダを召喚しない")
    }

    console.log("=== 9. BSC25-015-e1（アタック時コア1除去＋エスペランサありでさらに2除去） ===")
    {
        const s = game("bsc25-015")
        enableSoulCore(s)
        const desp = put(s, "p1", DESPERIA, 1)
        put(s, "p1", TEST_ESPERANZA, 1)
        const enemy = put(s, "p2", VANILLA, 4)
        s.players.p2.soulCore = { zone: "instance", instanceId: enemy.instanceId }
        enemy.soulCoreOn = true
        const oppReserveBefore = s.players.p2.reserve
        enterAttack(s)
        handleAction(s, "p1", { type: "attack", instanceId: desp.instanceId })
        assert(s.players.p2.reserve === oppReserveBefore + 3, "015-1: エスペランサがいるため計3個のコアを相手リザーブへ")
    }

    console.log("=== 10. BSC25-017-e1・e2・e3（白扱い／相手アタック時コア除去+ボイド1／合体時破壊耐性） ===")
    {
        const s = game("bsc25-017")
        enableSoulCore(s)
        const shibata = put(s, "p1", SHIBATA, 3) // Lv2
        const sakuma = put(s, "p1", TEST_SAKUMA, 1)
        const brave = createInstance(DINO_BRAVE, s.turn, 0)
        attachBrave(s, "p1", shibata, brave, { slot: "left" })
        refreshLevelAsOverrides(s)

        // e1: 白としても扱う
        assert(instHasColor(shibata, "white") && instHasColor(shibata, "purple"), "017-1: 紫かつ白としても扱う")

        // e3: 合体時Lv2＋サクマありで相手効果破壊されない
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 20000 } }, shibata.instanceId, ["red"], "magic")
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === shibata.instanceId), "017-3: サクマがいる間、合体時Lv2のシバタは相手の効果で破壊されない")

        // e2: 相手アタック時に相手スピリットのコア1除去＋ボイドからコア1個自身へ
        const enemy = put(s, "p2", VANILLA, 3)
        s.players.p2.soulCore = { zone: "instance", instanceId: enemy.instanceId }
        enemy.soulCoreOn = true
        const shibataCoresBefore = shibata.cores
        const oppReserveBefore = s.players.p2.reserve
        s.turnPlayer = "p2"
        s.phase = "attack"
        s.battle = null
        handleAction(s, "p2", { type: "attack", instanceId: enemy.instanceId })
        assert(s.players.p2.reserve === oppReserveBefore + 1, "017-2: 相手アタック時に相手スピリットのコア1個をリザーブへ")
        assert(shibata.cores === shibataCoresBefore + 1, "017-2: ボイドからコア1個をシバタに置いた")
        assert(sakuma.instanceId !== "", "017: 確認用")
    }
} finally {
    CARD_DB.delete(TEST_LIPIZZANER)
    CARD_DB.delete(TEST_WARMONGER)
    CARD_DB.delete(TEST_ESPERANZA)
    CARD_DB.delete(TEST_SAKUMA)
    CARD_DB.delete(TEST_BP3K_MAGIC)
    CARD_DB.delete(TEST_BP7K)
    CARD_DB.delete(TEST_PM_AS_WM)
}

summary()
