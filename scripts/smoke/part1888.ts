// smoke パート1888（BS41 u01：煌臨編 段2 赤15枚・BS41-001〜006, 008〜012, 059, 085, RV001, RV002）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { instColors } from "../../shared/rules/level"
import { effectiveCost } from "../../shared/cost"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const C001 = "BS41-001" // 恐龍同盟 マノブロウサウルス（赤・コスト2・地竜）
const C002 = "BS41-002" // 恐龍同盟 剣翼のプテロダーク（赤・コスト3・地竜）
const C003 = "BS41-003" // 彗星竜サングレーザー（赤・コスト3・星竜）
const C004 = "BS41-004" // サーバルランナー（赤・コスト4・皇獣）
const C005 = "BS41-005" // ソーラーウィンド・ドラゴン（赤・コスト4・星竜）
const C006 = "BS41-006" // 機関獣バルカン・ティーガ（赤・コスト5・皇獣）
const C008 = "BS41-008" // 恐龍同盟 鎧角のドレッドロサウルス（赤・コスト6・地竜）
const C009 = "BS41-009" // 煌星第七使徒ハイペリオン（赤・コスト6・星竜）
const C010 = "BS41-010" // 爆星龍ガンマレイ・バースト・ドラゴン（赤・コスト7・星竜）
const C011 = "BS41-011" // 煌星第二使徒スターゲイズ（赤・コスト8・星竜）
const C012 = "BS41-012" // 暴双恐龍スーパーディラノス（赤・コスト8・地竜/皇獣）
const C059 = "BS41-059" // モビルペンタン アンプルウィング（白/黄・コスト8・漂精/機獣）
const C085 = "BS41-085" // スターレインリボーン（赤マジック・コスト4）
const RV001 = "BS41-RV001" // レイニードル（赤・コスト1・星竜）
const RV002 = "BS41-RV002" // 激神皇カタストロフドラゴン（赤・コスト10・古竜/虚神）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス・コスト3）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3）
const MILL_SP = "BS03-073" // 相手のデッキを上から1枚破棄する召喚時スピリット
const YELLOW7 = "BS28-043" // 歌姫提督ミレファ（黄・コスト7）
const WURM = "X004" // 龍星神ジーク・メテオヴルム（赤・コスト7・名前に「ヴルム」）
const ULT1 = "BSC17-001" // アルティメット・ブレイドラ（赤アルティメット・コスト1・Lv3 BP3000）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4・Lv3 BP6000）
const ON_DESTROY_DRAW = "BS41-013" // グラッジドラゴン（Lv2破壊時1ドロー）

const TEST_DISCARD_BURST = "TEST-BS41U01-DISCARD-BURST"
const TEST_DISCARD_BURST_OWN = "TEST-BS41U01-DISCARD-BURST-OWN"
const TEST_MILL_OPP = "TEST-BS41U01-MILL-OPP"
const TEST_MILL_OWN = "TEST-BS41U01-MILL-OWN"
const TEST_DESTROY_MAGIC = "TEST-BS41U01-DESTROY-MAGIC"

CARD_DB.set(TEST_DISCARD_BURST, {
    ...getCard("BS01-115"),
    cardId: TEST_DISCARD_BURST,
    name: "相手バースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U01-DB-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "opponent", count: 1 } }],
} as never)
CARD_DB.set(TEST_DISCARD_BURST_OWN, {
    ...getCard("BS01-115"),
    cardId: TEST_DISCARD_BURST_OWN,
    name: "自分バースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U01-DBO-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "own", count: 1 } }],
} as never)
CARD_DB.set(TEST_MILL_OPP, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OPP,
    name: "相手デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U01-MO-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "opponent", count: 2 } }],
} as never)
CARD_DB.set(TEST_MILL_OWN, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OWN,
    name: "自分デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U01-MN-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
} as never)
CARD_DB.set(TEST_DESTROY_MAGIC, {
    ...getCard("BS01-115"),
    cardId: TEST_DESTROY_MAGIC,
    name: "相手破壊マジックテスト",
    cost: 0,
    reduction: [],
    flash: true,
    effects: [{ id: "TEST-BS41U01-DM-e1", kind: "magic", timing: "flash", action: { type: "destroy", target: "opponentSpirit", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [C001, C002, C003, C004, C005, C006, C008, C009, C010, C011, C012, C059, C085, RV001, RV002]) {
        assert(getCard(id) !== undefined, `${id} が存在する`)
    }
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).family.includes("地竜"), "VANILLA")
    assert(getCard(NEXUS).type === "nexus", "NEXUS")
    assert(getCard(BRAVE).type === "brave", "BRAVE")
    assert(getCard(MILL_SP).type === "spirit", "MILL_SP")
    assert(getCard(YELLOW7).colors.includes("yellow") && getCard(YELLOW7).cost >= 5, "YELLOW7")
    assert(getCard(WURM).name.includes("ヴルム"), "WURM")
    assert(getCard(ULT1).type === "ultimate" && getCard(ULT1).cost === 1, "ULT1")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4")
    assert(hasKeyword(C006, "kourin") && hasKeyword(C008, "kourin") && hasKeyword(C009, "kourin"), "煌臨持ち")
    assert(hasKeyword(C011, "kourin") && hasKeyword(C012, "kourin") && hasKeyword(C059, "kourin") && hasKeyword(RV002, "kourin"), "煌臨持ち2")
}

function coresForLv(cardId: string, lv: number): number {
    const def = getCard(cardId)
    const found = def.levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 12
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const zone = getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"
    s.players[pid].field[zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function isImmune(s: GameState, ownerPid: PlayerId, target: ReturnType<typeof createInstance>, sourceType: "spirit" | "brave" | "magic"): boolean {
    return boardResistanceAgainst(s, ownerPid, target, {
        op: "destroy",
        scope: "targeted",
        actorPid: ownerPid === "p1" ? "p2" : "p1",
        sourceType,
        sourceColors: ["red"],
    }) !== null
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 8 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

function inOwnFlash(s: GameState, use: () => string | null): string | null {
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1 に優先権")
    const err = use()
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const ans = pc.options !== undefined ? { option: pc.options[0]! } : pc.cardIndices !== undefined ? { cardIndex: pc.cardIndices[0]! } : { instanceId: pc.candidates[0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
    }
    s.battle = null
    s.isFlashTiming = false
    s.flashCount = 0
    s.priorityPlayer = null as never
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== dummy)
    refreshLevelAsOverrides(s)
    return err
}

console.log("=== 1. BS41-001 恐龍同盟 マノブロウサウルス（e1 デッキ破棄対策 / e2 Lv2緑色シンボル） ===")
{
    // e1: 相手のデッキ破棄効果で破棄されるとき、このターンデッキ破棄無効＋ノーコスト召喚
    const s = game("001-e1", "main")
    s.players.p2.deck = [C001, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [TEST_MILL_OPP]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "相手デッキ2枚破棄を使う")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C001), "001-e1: 破棄されるかわりに召喚された")
    assert(!s.players.p2.trashCards.includes(C001), "001-e1: トラッシュに行っていない")
    assert(s.players.p2.deck.length === 3, "001-e1: 2枚目の破棄は防がれた")
    // 動かない: 自分の効果で破棄されるときは発動しない
    const sOwn = game("001-e1-own", "main")
    sOwn.players.p1.deck = [C001, VANILLA]
    sOwn.players.p1.hand = [TEST_MILL_OWN]
    assert(act(sOwn, "p1", { type: "castMagic", handIndex: 0 }) === null, "自分デッキ1枚破棄")
    assert(sOwn.players.p1.trashCards.includes(C001) && !sOwn.players.p1.field.spirits.some((x) => x.cardId === C001), "001-e1: 自分の破棄では召喚されない")

    // e2: Lv2 色とシンボルは緑としても扱う / Lv1 では赤のみ
    const s2 = game("001-e2", "main")
    const sp = putSpirit(s2, "p1", C001, coresForLv(C001, 1))
    assert(instColors(sp).includes("red") && !instColors(sp).includes("green"), "001-e2: Lv1は緑として扱わない")
    assert(countSymbols(s2.players.p1, ["green"]) === 0, "001-e2: Lv1は緑シンボル0")
    sp.cores = coresForLv(C001, 2)
    refreshLevelAsOverrides(s2)
    assert(instColors(sp).includes("green"), "001-e2: Lv2は緑としても扱う")
    assert(countSymbols(s2.players.p1, ["green"]) === 1 && countSymbols(s2.players.p1, ["red"]) === 1, "001-e2: Lv2は赤と緑のシンボル")
}

console.log("=== 2. BS41-002 恐龍同盟 剣翼のプテロダーク（e1 アタック時BP+4000 / e2 Lv2疲労時スピリット・ブレイヴ耐性） ===")
{
    const s = game("002-e1-e2")
    const sp = putSpirit(s, "p1", C002, coresForLv(C002, 2))
    const baseBp = effectiveBp(s, "p1", sp)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    assert(effectiveBp(s, "p1", sp) === baseBp + 4000, "002-e1: アタック時BP+4000")
    assert(sp.isRested, "疲労状態になっている")
    assert(isImmune(s, "p1", sp, "spirit"), "002-e2: Lv2疲労中は相手スピリット効果を受けない")
    assert(isImmune(s, "p1", sp, "brave"), "002-e2: Lv2疲労中は相手ブレイヴ効果を受けない")
    assert(!isImmune(s, "p1", sp, "magic"), "002-e2: 相手マジック効果は受ける")
    // 動かない: 回復状態・Lv1では耐性なし
    const s2 = game("002-e2-ng")
    const fresh = putSpirit(s2, "p1", C002, coresForLv(C002, 2), false)
    const lv1Rested = putSpirit(s2, "p1", C002, coresForLv(C002, 1), true)
    assert(!isImmune(s2, "p1", fresh, "spirit"), "002-e2: 回復状態では耐性なし")
    assert(!isImmune(s2, "p1", lv1Rested, "spirit"), "002-e2: Lv1では耐性なし")
}

console.log("=== 3. BS41-003 彗星竜サングレーザー（e1 アタック時1ドロー＆BP3000以下破壊） ===")
{
    const s = game("003-e1")
    const sp = putSpirit(s, "p1", C003, coresForLv(C003, 1))
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppHigh = putSpirit(s, "p2", C009, coresForLv(C009, 1)) // 高BP（オーラなし）
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    assert(s.players.p1.hand.length === 1, "003-e1: 1枚ドロー")
    assert(!s.players.p2.field.spirits.includes(oppLow), "003-e1: BP3000以下を破壊")
    assert(s.players.p2.field.spirits.includes(oppHigh), "003-e1: 高BPは残る")
}

console.log("=== 4. BS41-004 サーバルランナー（e1 1ドロー / e2 Lv2破壊→1ドロー） ===")
{
    // Lv2 対象あり: e1(1ドロー) + e2(破壊＋1ドロー) = 2ドロー
    const s = game("004-lv2")
    const sp = putSpirit(s, "p1", C004, coresForLv(C004, 2))
    const opp = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "Lv2アタック")
    assert(!s.players.p2.field.spirits.includes(opp), "004-e2: BP5000以下を破壊")
    assert(s.players.p1.hand.length === 2, "004-e1+e2: 合計2枚ドロー")

    // Lv2 対象なし: e1(1ドロー)のみ、e2の追加ドローは起きない
    const sNo = game("004-lv2-no")
    const spNo = putSpirit(sNo, "p1", C004, coresForLv(C004, 2))
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: spNo.instanceId }) === null, "対象なしアタック")
    assert(sNo.players.p1.hand.length === 1, "004-e2: 破壊できなければ追加ドローしない")

    // Lv1: e1のみ
    const s1 = game("004-lv1")
    const sp1 = putSpirit(s1, "p1", C004, coresForLv(C004, 1))
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "Lv1アタック")
    assert(s1.players.p2.field.spirits.includes(opp1) && s1.players.p1.hand.length === 1, "004: Lv1は破壊せず1ドローのみ")
}

console.log("=== 5. BS41-005 ソーラーウィンド・ドラゴン（e1 BP4000以下破壊＋効果無効 / e2 Lv2-3指定アタック） ===")
{
    // e1: 破壊時効果持ち（BS41-013 Lv2破壊時1ドロー）を破壊しても発揮されない
    const s = game("005-e1")
    const sp = putSpirit(s, "p1", C005, coresForLv(C005, 1))
    const opp = putSpirit(s, "p2", ON_DESTROY_DRAW, coresForLv(ON_DESTROY_DRAW, 2))
    assert(effectiveBp(s, "p2", opp) <= 4000, "対象BPは4000以下")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(opp), "005-e1: 破壊された")
    assert(s.players.p2.hand.length === 0, "005-e1: 破壊したスピリットの破壊時効果は発揮されない")

    // e2: Lv2 指定アタックできる / Lv1 は不可
    const s2 = game("005-e2")
    const lv2 = putSpirit(s2, "p1", C005, coresForLv(C005, 2))
    const target = putSpirit(s2, "p2", C012, coresForLv(C012, 1)) // 高BPでe1破壊されない
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lv2.instanceId, targetSpiritInstanceId: target.instanceId }) === null, "005-e2: Lv2は指定アタックできる")
    assert(s2.battle?.directed === true && s2.battle?.blockerInstanceId === target.instanceId, "005-e2: 指定先が記録される")

    const s1 = game("005-e2-lv1")
    const lv1 = putSpirit(s1, "p1", C005, coresForLv(C005, 1))
    const target1 = putSpirit(s1, "p2", C012, coresForLv(C012, 1))
    assert(handleAction(s1, "p1", { type: "attack", instanceId: lv1.instanceId, targetSpiritInstanceId: target1.instanceId }) !== null, "005-e2: Lv1は指定アタックできない")
}

console.log("=== 6. BS41-006 機関獣バルカン・ティーガ（e1 煌臨：皇獣 / e2 煌臨時5枚オープン→皇獣枚数だけBP10000以下破壊） ===")
{
    const s = game("006-e1-e2")
    const badHost = putSpirit(s, "p1", VANILLA, 1) // 地竜（皇獣ではない）
    const host = putSpirit(s, "p1", C004, 1) // 皇獣
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", ULT4, 1) // BP6000 アルティメット
    const opp3 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C006]
    // デッキ上5枚に皇獣スピリット2枚（C004, C006）を仕込む
    s.players.p1.deck = [C004, VANILLA, C006, VANILLA, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "006-e1: 非皇獣には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "006-e1: 皇獣に煌臨")
    assert(host.cardId === C006, "煌臨成立")
    const remain = s.players.p2.field.spirits.length + s.players.p2.field.ultimates.length
    assert(remain === 1, `006-e2: 皇獣2枚ぶんで2体破壊され残り1体（実際=${remain}）`)
    assert(s.players.p1.deck.length === 15, "006-e2: オープンした5枚はデッキの下に戻った")
    void opp1
    void opp2
    void opp3
}

console.log("=== 7. BS41-008 恐龍同盟 鎧角のドレッドロサウルス（e1 煌臨 / e2-e3 煌臨中ドロー / e4 Lv2疲労耐性） ===")
{
    const s = game("008-kourin")
    const lowChiryu = putSpirit(s, "p1", VANILLA, 1) // コスト1地竜（不可）
    const nonChiryu = putSpirit(s, "p1", C004, 1) // コスト4皇獣（不可）
    const okHost = putSpirit(s, "p1", C002, coresForLv(C002, 2)) // コスト3地竜（可）
    okHost.kourinOrigins = [VANILLA] // これで煌臨後に煌臨元2枚になる
    s.players.p1.hand = [C008]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowChiryu.instanceId })) !== null, "008-e1: コスト1地竜には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonChiryu.instanceId })) !== null, "008-e1: 非地竜には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId })) === null, "008-e1: コスト3地竜に煌臨")
    assert(s.players.p1.hand.length === 2, "008-e2: 煌臨時に煌臨元2枚ぶんで2枚ドロー")

    // e3: 煌臨中アタック時ドロー
    s.players.p1.hand = []
    okHost.cores = coresForLv(C008, 2)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: okHost.instanceId }) === null, "煌臨中アタック")
    assert(s.players.p1.hand.length === 2, "008-e3: 煌臨中アタック時2枚ドロー")
    assert(isImmune(s, "p1", okHost, "spirit"), "008-e4: Lv2疲労中は相手スピリット耐性")
    assert(isImmune(s, "p1", okHost, "brave"), "008-e4: Lv2疲労中は相手ブレイヴ耐性")

    // 動かない: 煌臨中でないアタックではドローしない
    const sNo = game("008-no-kourin")
    const plain = putSpirit(sNo, "p1", C008, coresForLv(C008, 2))
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非煌臨中アタック")
    assert(sNo.players.p1.hand.length === 0, "008-e3: 煌臨中でなければドローしない")
}

console.log("=== 8. BS41-009 煌星第七使徒ハイペリオン（e1 煌臨 / e2-e3 召喚・煌臨時全体破壊＆無効 / e4 煌臨中Lv2ネクサス破壊回復） ===")
{
    // e2: 召喚時
    const sSum = game("009-summon", "main")
    const oppDraw = putSpirit(sSum, "p2", ON_DESTROY_DRAW, coresForLv(ON_DESTROY_DRAW, 2))
    const oppSmall = putSpirit(sSum, "p2", VANILLA, 1)
    sSum.players.p1.hand = [C009]
    assert(act(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "通常召喚")
    assert(!sSum.players.p2.field.spirits.includes(oppDraw) && !sSum.players.p2.field.spirits.includes(oppSmall), "009-e2: BP8000以下すべて破壊")
    assert(sSum.players.p2.hand.length === 0, "009-e2: 破壊したスピリットの効果は発揮されない")

    // e1 + e3 + e4: 煌臨 → 煌臨時破壊 → Lv2アタック時ネクサス破壊で回復
    const s = game("009-kourin")
    const badYellow = putSpirit(s, "p1", YELLOW7, 1)
    const host = putSpirit(s, "p1", C003, coresForLv(C009, 2)) // 赤コスト3
    const opp = putSpirit(s, "p2", ON_DESTROY_DRAW, coresForLv(ON_DESTROY_DRAW, 2))
    const oppNex = putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [C009]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badYellow.instanceId })) !== null, "009-e1: 黄には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "009-e1: 赤コスト3に煌臨")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.length === 0, "009-e3: 煌臨時破壊＆効果発揮させない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "煌臨中Lv2アタック")
    assert(!s.players.p2.field.nexuses.includes(oppNex), "009-e4: 相手ネクサスを破壊した")
    assert(!host.isRested, "009-e4: 回復した")

    // 動かない: 非煌臨中ではネクサスを破壊せず回復しない
    const sNo = game("009-e4-no")
    const plain = putSpirit(sNo, "p1", C009, coresForLv(C009, 2))
    const oppNex2 = putNexus(sNo, "p2", NEXUS, 0)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非煌臨中アタック")
    assert(sNo.players.p2.field.nexuses.includes(oppNex2) && plain.isRested, "009-e4: 非煌臨中では発動しない")
}

console.log("=== 9. BS41-010 爆星龍ガンマレイ・バースト・ドラゴン（e1 相手破棄時全破壊＋バーストセット / e2 バースト召喚 / e3 召喚時星竜数破壊） ===")
{
    // e1: 相手によってセット中のバーストが破棄されたとき
    const s = game("010-e1", "main")
    placeBurst(s, "p2", C010)
    s.players.p2.hand = [C010]
    const p1Sp = putSpirit(s, "p1", VANILLA, 1)
    const p1Ult = putSpirit(s, "p1", ULT4, 1) // BP6000
    s.players.p1.hand = [TEST_DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "相手バースト破棄")
    assert(!s.players.p1.field.spirits.includes(p1Sp) && !s.players.p1.field.ultimates.includes(p1Ult), "010-e1: BP12000以下スピリット/アルティメット全破壊")
    assert(s.players.p2.burstSet !== null, "010-e1: 手札のバーストをセットした")
    // 動かない: 自分の効果で破棄時は発動しない
    const sOwn = game("010-e1-own", "main")
    sOwn.turnPlayer = "p2"
    placeBurst(sOwn, "p2", C010)
    const p1Stay = putSpirit(sOwn, "p1", VANILLA, 1)
    sOwn.players.p2.hand = [TEST_DISCARD_BURST_OWN]
    assert(act(sOwn, "p2", { type: "castMagic", handIndex: 0 }) === null, "自分バースト破棄")
    assert(sOwn.players.p1.field.spirits.includes(p1Stay), "010-e1: 自分の破棄では発動しない")

    // e2 + e3: バースト召喚 → 召喚時（星竜2体で2体破壊）
    const sB = game("010-e2-e3", "main")
    placeBurst(sB, "p2", C010)
    putSpirit(sB, "p2", C003, 1) // 星竜1体目（召喚されたC010と合わせて2体）
    const victim = putSpirit(sB, "p2", VANILLA, 1)
    putSpirit(sB, "p1", VANILLA, 1)
    putSpirit(sB, "p1", ULT4, 1)
    putSpirit(sB, "p1", VANILLA, 1)
    destroySpirit(sB, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    const summoned = sB.players.p2.field.spirits.find((x) => x.cardId === C010)
    assert(summoned !== undefined, "010-e2: バーストで召喚された")
    const oppRemain = sB.players.p1.field.spirits.length + sB.players.p1.field.ultimates.length
    assert(oppRemain === 1, `010-e3: 星竜2体ぶんで2体破壊され残り1体（実際=${oppRemain}）`)
}

console.log("=== 10. BS41-011 煌星第二使徒スターゲイズ（e1 煌臨 / e2 煌臨時ターン中完全耐性 / e3 フラッシュ煌臨元星竜召喚＆回復） ===")
{
    const s = game("011-all")
    const lowSeiryu = putSpirit(s, "p1", C003, 1) // コスト3星竜（不可）
    const okSeiryu = putSpirit(s, "p1", C009, coresForLv(C011, 2)) // コスト6星竜（可）
    s.players.p1.hand = [C011]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowSeiryu.instanceId })) !== null, "011-e1: コスト4以下星竜には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okSeiryu.instanceId })) === null, "011-e1: コスト5以上星竜に煌臨")
    assert(isImmune(s, "p1", okSeiryu, "magic"), "011-e2: 煌臨したターン中は相手の効果を受けない")

    // e3: アタック中フラッシュで煌臨元の星竜(C009)を召喚して回復
    assert(handleAction(s, "p1", { type: "attack", instanceId: okSeiryu.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1フラッシュ")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: okSeiryu.instanceId, effectId: "BS41-011-e3" }) === null, "011-e3: フラッシュ起動")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C009), "011-e3: 煌臨元の星竜が召喚された")
    assert((okSeiryu.kourinOrigins?.length ?? 0) === 0, "011-e3: 煌臨元から抜けた")
    assert(!okSeiryu.isRested, "011-e3: スターゲイズが回復した")

    // 動かない: Lv1 では起動不可
    const sLv1 = game("011-e3-lv1")
    const sp1 = putSpirit(sLv1, "p1", C011, coresForLv(C011, 1), false, [C009])
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "Lv1アタック")
    assert(handleAction(sLv1, "p2", { type: "pass" }) === null, "p1フラッシュ")
    assert(handleAction(sLv1, "p1", { type: "activateAbility", instanceId: sp1.instanceId, effectId: "BS41-011-e3" }) !== null, "011-e3: Lv1では起動できない")
}

console.log("=== 11. BS41-012 暴双恐龍スーパーディラノス（e1 煌臨 / e2 地竜・皇獣BP+10000 / e3 煌臨中バトル終了時ライフ→トラッシュ） ===")
{
    const s = game("012-all")
    const badHost = putSpirit(s, "p1", C009, 1) // 星竜（不可）
    const host = putSpirit(s, "p1", C006, coresForLv(C012, 2)) // コスト5皇獣（可）
    host.kourinOrigins = [VANILLA] // 煌臨後に煌臨元2枚になる
    const allyChiryu = putSpirit(s, "p1", VANILLA, 1) // 地竜 BP1000 -> 11000
    const allySeiryu = putSpirit(s, "p1", C003, 1) // 星竜（上がらない）
    const seiryuBase = effectiveBp(s, "p1", allySeiryu)
    s.players.p1.hand = [C012]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "012-e1: 星竜には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "012-e1: コスト5皇獣に煌臨")
    assert(effectiveBp(s, "p1", allyChiryu) === 11000, "012-e2: 地竜がBP+10000")
    assert(effectiveBp(s, "p1", allySeiryu) === seiryuBase, "012-e2: 星竜は上がらない")

    // e3: バトル終了時に煌臨元2枚ぶんで相手ライフ2個を相手トラッシュへ
    const oppLifeBefore = s.players.p2.life
    const oppTrashBefore = s.players.p2.trashCores
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    closeFlash(s)
    assert(s.battle === null, "バトル終了")
    assert(s.players.p2.life === oppLifeBefore - 2, "012-e3: ライフが2減った")
    assert(s.players.p2.trashCores === oppTrashBefore + 2, `012-e3: 減ったコアが相手トラッシュへ（増分=${s.players.p2.trashCores - oppTrashBefore}）`)

    // 動かない: 非煌臨中ではライフが減らない
    const sNo = game("012-e3-no")
    const plain = putSpirit(sNo, "p1", C012, coresForLv(C012, 2))
    const blk2 = putSpirit(sNo, "p2", VANILLA, 1)
    const life2 = sNo.players.p2.life
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非煌臨中アタック")
    closeFlash(sNo)
    assert(handleAction(sNo, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "ブロック")
    closeFlash(sNo)
    assert(sNo.players.p2.life === life2, "012-e3: 非煌臨中では減らない")
}

console.log("=== 12. BS41-059 モビルペンタン アンプルウィング（e1 煌臨：白/黄＆コスト5以上 / e2 Lv3黄煌臨元シンボル追加） ===")
{
    const s = game("059-all")
    const badRed = putSpirit(s, "p1", C009, 1) // 赤コスト6（不可）
    const okYellow = putSpirit(s, "p1", YELLOW7, coresForLv(C059, 3)) // 黄コスト7（可）
    okYellow.kourinOrigins = [YELLOW7, VANILLA] // 黄2枚＋赤1枚になる
    s.players.p1.hand = [C059]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badRed.instanceId })) !== null, "059-e1: 赤には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okYellow.instanceId })) === null, "059-e1: 黄コスト7に煌臨")
    // BS41-059 自体のシンボル（白1黄1）+ 黄の煌臨元2枚ぶんで黄シンボル+2 = 黄3
    assert(countSymbols(s.players.p1, ["yellow"]) === 3, `059-e2: Lv3で黄煌臨元2枚ぶん黄シンボル+2（実際=${countSymbols(s.players.p1, ["yellow"])}）`)
    // 動かない: Lv2 では増えない
    okYellow.cores = coresForLv(C059, 2)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "059-e2: Lv2では追加されない")
}

console.log("=== 13. BS41-085 スターレインリボーン（e1 メイン2モード / e2 フラッシュBP+2000） ===")
{
    // e1 モード1: トラッシュのスピリット1枚を手札に戻す
    const s1 = game("085-m1", "main", true)
    s1.players.p1.trashCards = [VANILLA, C003]
    s1.players.p1.hand = [C085]
    assert(act(s1, "p1", { type: "castMagic", handIndex: 0 }) === null, "メイン使用")
    assert(s1.pendingChoice !== null && s1.pendingChoice.options !== undefined, "モード選択待ち")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) === null, "モード1を選ぶ")
    if (s1.pendingChoice) {
        assert(handleAction(s1, "p1", { type: "resolveChoice", cardIndex: s1.pendingChoice.cardIndices![0]! }) === null, "1枚選ぶ")
    }
    assert(s1.players.p1.hand.length === 1, "085-e1モード1: スピリット1枚回収")

    // e1 モード2: 星竜スピリット3枚を手札に戻す
    const s2 = game("085-m2", "main", true)
    s2.players.p1.trashCards = [C003, C005, C009, VANILLA]
    s2.players.p1.hand = [C085]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "メイン使用2")
    assert(s2.pendingChoice !== null && s2.pendingChoice.options !== undefined, "モード選択待ち2")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! }) === null, "モード2を選ぶ")
    for (let i = 0; i < 4 && s2.pendingChoice; i++) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", cardIndex: s2.pendingChoice.cardIndices![0]! }) === null, "星竜を選ぶ")
    }
    assert(s2.players.p1.hand.length === 3 && !s2.players.p1.hand.includes(VANILLA), "085-e1モード2: 星竜3枚回収")

    // e2 フラッシュ: BP+2000
    const sF = game("085-flash")
    const sp = putSpirit(sF, "p1", VANILLA, 1)
    sF.players.p1.hand = [C085]
    assert(handleAction(sF, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    assert(handleAction(sF, "p2", { type: "pass" }) === null, "p1フラッシュ")
    assert(handleAction(sF, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュ使用")
    assert(effectiveBp(sF, "p1", sp) === 3000, "085-e2: BP+2000された")
}

console.log("=== 14. BS41-RV001 レイニードル（e1 ヴルム召喚時赤シンボル+1） ===")
{
    const s = game("rv001-e1", "main")
    putSpirit(s, "p1", RV001, 1) // 赤シンボル1 + ヴルム召喚時追加1 = 2
    // X004 はコスト7軽減赤6 → レイニードル1体だけで軽減2になりコスト5
    assert(effectiveCost(s, "p1", getCard(WURM)) === 5, `RV001-e1: ヴルム召喚時は赤シンボル+1でコスト5（実際=${effectiveCost(s, "p1", getCard(WURM))}）`)
    // 非ヴルム（C009 コスト6軽減赤3）は軽減1のままコスト5
    assert(effectiveCost(s, "p1", getCard(C009)) === 5, `RV001-e1: 非ヴルムは追加されずコスト5（実際=${effectiveCost(s, "p1", getCard(C009))}）`)
}

console.log("=== 15. BS41-RV002 激神皇カタストロフドラゴン（e1 煌臨 / e2-e3 召喚・煌臨時破壊＆ドロー / e4 強制ブロック / e5 ブロック時回復） ===")
{
    // e2: 召喚時（赤スピリット2体で2体破壊＋2ドロー）
    const sSum = game("rv002-summon", "main")
    putSpirit(sSum, "p1", VANILLA, 1)
    putSpirit(sSum, "p2", VANILLA, 1)
    putSpirit(sSum, "p2", C012, coresForLv(C012, 1))
    sSum.players.p1.hand = [RV002]
    assert(act(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "通常召喚")
    assert(sSum.players.p2.field.spirits.length === 0, "RV002-e2: 赤2体ぶんで2体破壊")
    assert(sSum.players.p1.hand.length === 2, "RV002-e2: 2枚ドロー")

    // e1 + e3 + e4 + e5: コスト6以上＆Lv3に煌臨 → 煌臨時破壊＆ドロー → アタック時強制ブロック＆ブロック時回復
    const s = game("rv002-kourin")
    const badLv2 = putSpirit(s, "p1", C011, coresForLv(C011, 2)) // コスト8だがLv2（不可）
    const badCost5 = putSpirit(s, "p1", C006, coresForLv(C006, 3)) // Lv3だがコスト5（不可）
    const okHost = putSpirit(s, "p1", C011, coresForLv(C011, 3)) // コスト8＆Lv3（可）
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [RV002]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badLv2.instanceId })) !== null, "RV002-e1: Lv2には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badCost5.instanceId })) !== null, "RV002-e1: コスト5には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId })) === null, "RV002-e1: コスト8Lv3に煌臨")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p1.hand.length === 4, `RV002-e3: 煌臨時破壊＆ドロー（赤4体ぶん、実際=${s.players.p1.hand.length}）`)

    // e4 + e5: Lv2アタック → 強制ブロック（ライフで受けられない）→ ブロックされると回復
    okHost.cores = coresForLv(RV002, 2)
    refreshLevelAsOverrides(s)
    const oppUlt = putSpirit(s, "p2", ULT4, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: okHost.instanceId }) === null, "Lv2アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "RV002-e4: 強制ブロックのためライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId }) === null, "アルティメットでブロック")
    assert(!okHost.isRested, "RV002-e5: ブロックされたので回復した")

    // 動かない: Lv1では強制ブロックされない
    const sLv1 = game("rv002-lv1")
    const sp1 = putSpirit(sLv1, "p1", RV002, coresForLv(RV002, 1))
    putSpirit(sLv1, "p2", VANILLA, 1)
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "Lv1アタック")
    closeFlash(sLv1)
    assert(handleAction(sLv1, "p2", { type: "takeLife" }) === null, "RV002-e4: Lv1はライフで受けられる")
    assert(sp1.isRested, "RV002-e5: ブロックされないので回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1888）")
