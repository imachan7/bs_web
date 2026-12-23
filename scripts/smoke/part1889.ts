// smoke パート1889（BS41 u02：煌臨編 段2 紫9枚・BS41-013, 014, 016, 019, 020, 022, 075, 087, CP05）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { instColors } from "../../shared/rules/level"

const C013 = "BS41-013" // グラッジドラゴン（紫・コスト2・死竜）
const C014 = "BS41-014" // 勇輝ライノエッジスネーク（紫・コスト3・輝属/妖蛇）
const C016 = "BS41-016" // 四剣鬼カトルス（紫・コスト4・呪鬼）
const C019 = "BS41-019" // 煌蛇ツノクサリ（紫・コスト5・妖蛇）
const C020 = "BS41-020" // 騎紫竜ヴァイオローゼス（紫・コスト5・死竜）
const C022 = "BS41-022" // 虚龍ホロゥドラゴン（紫・コスト7・神将/死竜）
const C075 = "BS41-075" // 魔界七将眠る霊廟（紫ネクサス・コスト4）
const C087 = "BS41-087" // デスブレス（紫マジック・コスト4）
const CP05 = "BS41-CP05" // 魔界七将ベルゼビート（紫・コスト7・呪鬼）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス・コスト3）
const KYOSHIN = "X001" // 神龍皇ジーク・カタストロフドラゴン（虚神）
const DESPERADO = "BS01-X02" // 魔界七将デスペラード（紫・コスト8・呪鬼・魔界七将）
const ULT1 = "BSC17-001" // アルティメット・ブレイドラ（赤アルティメット・コスト1）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4）
const K_KYOSHIN = "BS41-RV002" // 激神皇カタストロフドラゴン（虚神・《煌臨：コスト6以上＆Lv3》）
const K_WHITE_HOST = "BS41-059" // モビルペンタン アンプルウィング（白/黄・コスト8）

const TEST_DISCARD_BURST = "TEST-BS41U02-DISCARD-BURST"
const TEST_DISCARD_BURST_OWN = "TEST-BS41U02-DISCARD-BURST-OWN"

CARD_DB.set(TEST_DISCARD_BURST, {
    ...getCard("BS01-115"),
    cardId: TEST_DISCARD_BURST,
    name: "相手バースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U02-DB-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "opponent", count: 1 } }],
} as never)
CARD_DB.set(TEST_DISCARD_BURST_OWN, {
    ...getCard("BS01-115"),
    cardId: TEST_DISCARD_BURST_OWN,
    name: "自分バースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U02-DBO-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "own", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [C013, C014, C016, C019, C020, C022, C075, C087, CP05]) {
        assert(getCard(id) !== undefined, `${id} が存在する`)
    }
    assert(getCard(KYOSHIN).family.includes("虚神"), "KYOSHIN")
    assert(getCard(DESPERADO).name.includes("魔界七将") && getCard(DESPERADO).family.includes("呪鬼"), "DESPERADO")
    assert(getCard(ULT1).type === "ultimate" && getCard(ULT1).cost <= 3, "ULT1")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4")
    assert(hasKeyword(C019, "kourin") && hasKeyword(C020, "kourin") && hasKeyword(K_KYOSHIN, "kourin"), "煌臨持ち")
}

function coresForLv(cardId: string, lv: number): number {
    const def = getCard(cardId)
    const found = def.levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

console.log("=== 1. BS41-013 グラッジドラゴン（e1 白としても扱う / e2 Lv2ブロック時1ドロー / e3 Lv2破壊時1ドロー） ===")
{
    const s = game("013-all")
    const sp = putSpirit(s, "p2", C013, coresForLv(C013, 2))
    assert(instColors(sp).includes("white") && instColors(sp).includes("purple"), "013-e1: 紫と白として扱う")
    assert(countSymbols(s.players.p2, ["white"]) === 1 && countSymbols(s.players.p2, ["purple"]) === 1, "013-e1: 白シンボルもある")

    // e2: Lv2 ブロック時1ドロー（高BPの相手には負けて破壊時e3も誘発するので、低BPをブロックしてe2単体確認）
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: sp.instanceId }) === null, "Lv2ブロック")
    assert(s.players.p2.hand.length === 1, "013-e2: Lv2ブロック時1ドロー")
    closeFlash(s)

    // e3: Lv2 破壊時1ドロー
    s.players.p2.hand = []
    destroySpirit(s, "p2", sp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.hand.length === 1, "013-e3: Lv2破壊時1ドロー")

    // 動かない: Lv1ではブロック時・破壊時ともにドローしない
    const s1 = game("013-lv1")
    const sp1 = putSpirit(s1, "p2", C013, coresForLv(C013, 1))
    const atk1 = putSpirit(s1, "p1", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "アタック1")
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "block", instanceId: sp1.instanceId }) === null, "Lv1ブロック")
    assert(s1.players.p2.hand.length === 0, "013-e2: Lv1ブロック時はドローしない")
    closeFlash(s1)
    destroySpirit(s1, "p2", sp1.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s1.players.p2.hand.length === 0, "013-e3: Lv1破壊時はドローしない")
}

console.log("=== 2. BS41-014 勇輝ライノエッジスネーク（e1 召喚時2枚オープン→ネクサス回収・残り破棄 / e2 Lv2誕晶神・輝属アタック時コア除去） ===")
{
    // e1: 召喚時
    const s = game("014-e1", "main")
    s.players.p1.deck = [NEXUS, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    s.players.p1.hand = [C014]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    assert(s.players.p1.hand.includes(NEXUS), "014-e1: ネクサスを手札に加えた")
    assert(s.players.p1.trashCards.includes(VANILLA), "014-e1: 残ったカードは破棄された")

    // e2: Lv2 輝属アタック時に相手スピリットのコア1個をリザーブへ
    const s2 = game("014-e2")
    const sp = putSpirit(s2, "p1", C014, coresForLv(C014, 2)) // 輝属持ち
    const opp = putSpirit(s2, "p2", VANILLA, 3)
    const rBefore = s2.players.p2.reserve
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "輝属アタック")
    assert(opp.cores === 2 && s2.players.p2.reserve === rBefore + 1, "014-e2: 相手コア1個をリザーブへ")

    // 動かない: 非誕晶神/非輝属のアタックでは発動しない
    const sNg = game("014-e2-ng")
    putSpirit(sNg, "p1", C014, coresForLv(C014, 2))
    const plain = putSpirit(sNg, "p1", VANILLA, 1)
    const oppNg = putSpirit(sNg, "p2", VANILLA, 3)
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非輝属アタック")
    assert(oppNg.cores === 3, "014-e2: 非誕晶神/非輝属では発動しない")
}

console.log("=== 3. BS41-016 四剣鬼カトルス（e1 バースト4体コア1個ずつ除去＋召喚 / e2 Lv2-3破壊時コア4個除去） ===")
{
    const s = game("016-all", "main")
    placeBurst(s, "p2", C016)
    const victim = putSpirit(s, "p2", VANILLA, 1)
    const e1 = putSpirit(s, "p1", VANILLA, 2)
    const e2 = putSpirit(s, "p1", VANILLA, 2)
    const e3 = putSpirit(s, "p1", VANILLA, 2)
    const e4 = putSpirit(s, "p1", VANILLA, 2)
    const e5 = putSpirit(s, "p1", VANILLA, 2)
    destroySpirit(s, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    const summoned = s.players.p2.field.spirits.find((x) => x.cardId === C016)
    assert(summoned !== undefined, "016-e1: バーストで召喚された")
    const reduced = [e1, e2, e3, e4, e5].filter((x) => x.cores === 1).length
    assert(reduced === 4, `016-e1: 相手スピリット4体から1個ずつ除去（実際=${reduced}）`)

    // e2: Lv2 破壊時 相手スピリット1体のコア4個をリザーブへ
    summoned!.cores = coresForLv(C016, 2)
    refreshLevelAsOverrides(s)
    const fat = putSpirit(s, "p1", VANILLA, 5)
    destroySpirit(s, "p2", summoned!.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    // 自動選択で5コア持ちか別対象から最大4個除去されるため、総減少量で確認
    const totalNow = s.players.p1.field.spirits.reduce((a, x) => a + x.cores, 0)
    assert(fat.cores === 1 || totalNow < 11, "016-e2: Lv2破壊時コア除去が発動した")

    // 動かない: Lv1破壊時では発動しない
    const s1 = game("016-lv1", "main")
    const sp1 = putSpirit(s1, "p2", C016, coresForLv(C016, 1))
    const opp1 = putSpirit(s1, "p1", VANILLA, 5)
    destroySpirit(s1, "p2", sp1.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(opp1.cores === 5, "016-e2: Lv1では発動しない")
}

console.log("=== 4. BS41-019 煌蛇ツノクサリ（e1 煌臨：妖蛇 / e2-e3 召喚・煌臨時1ドロー / e4 Lv2アタック時コア除去→1ドロー） ===")
{
    // e2: 召喚時1ドロー
    const sSum = game("019-summon", "main")
    sSum.players.p1.hand = [C019]
    assert(act(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    assert(sSum.players.p1.hand.length === 1, "019-e2: 召喚時1ドロー")

    // e1 + e3 + e4: 妖蛇に煌臨 → 煌臨時1ドロー → Lv2アタック時コア除去→1ドロー
    const s = game("019-kourin")
    const badHost = putSpirit(s, "p1", VANILLA, 1) // 非妖蛇
    const host = putSpirit(s, "p1", C014, coresForLv(C019, 2)) // 妖蛇
    const opp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C019]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "019-e1: 非妖蛇には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "019-e1: 妖蛇に煌臨")
    assert(s.players.p1.hand.length === 1, "019-e3: 煌臨時1ドロー")
    s.players.p1.hand = []
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "Lv2アタック")
    assert(opp.cores === 2 && s.players.p1.hand.length === 1, "019-e4: コア除去して1ドロー")

    // 動かない: 対象がいないときはドローしない
    const sNo = game("019-e4-no")
    const spNo = putSpirit(sNo, "p1", C019, coresForLv(C019, 2))
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: spNo.instanceId }) === null, "対象なしアタック")
    assert(sNo.players.p1.hand.length === 0, "019-e4: コアを置けなければドローしない")
}

console.log("=== 5. BS41-020 騎紫竜ヴァイオローゼス（e1 煌臨：紫/白 / e2 煌臨時コア除去 / e3 煌臨中Lv2-3アタック時BP以下バウンス） ===")
{
    const s = game("020-all")
    const badRed = putSpirit(s, "p1", VANILLA, 1) // 赤（不可）
    const host = putSpirit(s, "p1", K_WHITE_HOST, coresForLv(C020, 2)) // 白（可）
    host.kourinOrigins = [C013] // 煌臨後に煌臨元2枚
    const opp1 = putSpirit(s, "p2", VANILLA, 3)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [C020]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badRed.instanceId })) !== null, "020-e1: 赤には不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "020-e1: 白に煌臨")
    assert(opp1.cores + opp2.cores === 4, "020-e2: 煌臨時コア1個除去")

    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "煌臨中Lv2アタック")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2, "020-e3: 煌臨元2枚ぶんでBP以下2体を手札に戻した")

    // 動かない: 非煌臨中ではバウンスしない
    const sNo = game("020-e3-no")
    const plain = putSpirit(sNo, "p1", C020, coresForLv(C020, 2))
    putSpirit(sNo, "p2", VANILLA, 1)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非煌臨中アタック")
    assert(sNo.players.p2.field.spirits.length === 1, "020-e3: 非煌臨中では戻さない")
}

console.log("=== 6. BS41-022 虚龍ホロゥドラゴン（e1 バースト6枚オープン虚神回収→ボイド送り＋召喚 / e2 Lv3虚神煌臨時ライフ→リザーブ） ===")
{
    const s = game("022-e1")
    placeBurst(s, "p2", C022)
    // デッキ上6枚に虚神2枚（KYOSHIN, K_KYOSHIN）を仕込む
    s.players.p2.deck = [KYOSHIN, VANILLA, K_KYOSHIN, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    const atk = putSpirit(s, "p1", VANILLA, 4)
    const p1ResBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C022), "022-e1: バースト召喚された")
    assert(s.players.p2.hand.includes(KYOSHIN) && s.players.p2.hand.includes(K_KYOSHIN), `022-e1: 虚神2枚を手札に加えた（hand=${s.players.p2.hand.join(",")}）`)
    assert(atk.cores === 2 && s.players.p1.reserve === p1ResBefore, `022-e1: 手札に加えた2枚ぶんでコア2個をボイドへ（atk.cores=${atk.cores}）`)

    // 虚神が0枚なら、残りをデッキの下へ戻してもコアは減らない
    const s0 = game("022-e1-zero")
    placeBurst(s0, "p2", C022)
    s0.players.p2.deck = Array.from({ length: 16 }, () => VANILLA)
    const atk0 = putSpirit(s0, "p1", VANILLA, 4)
    handleAction(s0, "p1", { type: "attack", instanceId: atk0.instanceId })
    takeLifeAndResolve(s0, "p2")
    assert(s0.players.p2.field.spirits.some((x) => x.cardId === C022) && atk0.cores === 4, `022-e1: 虚神0枚ならコアは減らず召喚だけ（atk.cores=${atk0.cores}）`)

    // e2: Lv3 自分のアタックステップ 虚神が《煌臨》したとき相手ライフ1個をリザーブへ
    const s2 = game("022-e2")
    putSpirit(s2, "p1", C022, coresForLv(C022, 3))
    const host = putSpirit(s2, "p1", C022, coresForLv(C022, 3)) // コスト7＆Lv3
    s2.players.p1.hand = [K_KYOSHIN] // 虚神の煌臨持ち
    const lifeBefore = s2.players.p2.life
    const resBefore = s2.players.p2.reserve
    assert(inOwnFlash(s2, () => handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "虚神を煌臨")
    assert(s2.players.p2.life === lifeBefore - 1 && s2.players.p2.reserve === resBefore + 1, "022-e2: 虚神煌臨で相手ライフ1個をリザーブへ")

    // 動かない: 非虚神の煌臨やLv2では発動しない
    const sNg = game("022-e2-ng")
    putSpirit(sNg, "p1", C022, coresForLv(C022, 3))
    const yoshaHost = putSpirit(sNg, "p1", C014, 1)
    sNg.players.p1.hand = [C019] // 非虚神の煌臨
    const lifeNg = sNg.players.p2.life
    assert(inOwnFlash(sNg, () => handleAction(sNg, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yoshaHost.instanceId })) === null, "非虚神を煌臨")
    assert(sNg.players.p2.life === lifeNg, "022-e2: 非虚神の煌臨では発動しない")
}

console.log("=== 7. BS41-075 魔界七将眠る霊廟（e1 配置時3枚破棄→煌臨持ち回収 / e2 Lv2煌臨時コア除去） ===")
{
    const s = game("075-e1", "main")
    s.players.p1.deck = [C019, VANILLA, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    s.players.p1.hand = [C075]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ネクサス配置")
    assert(s.players.p1.hand.includes(C019), "075-e1: 3枚破棄後に煌臨持ちスピリットを回収")
    assert(s.players.p1.trashCards.length === 2, "075-e1: 残り2枚はトラッシュ")

    // e2: Lv2 自分のアタックステップ 自分が煌臨したとき相手スピリットのコア1個をリザーブへ
    const s2 = game("075-e2")
    const nex = createInstance(C075, s2.turn, coresForLv(C075, 2))
    s2.players.p1.field.nexuses.push(nex)
    refreshLevelAsOverrides(s2)
    const host = putSpirit(s2, "p1", C014, 1)
    const opp = putSpirit(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [C019]
    assert(inOwnFlash(s2, () => handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "煌臨")
    assert(opp.cores === 2, "075-e2: Lv2で煌臨時コア1個除去")

    // 動かない: Lv1では発動しない
    const sLv1 = game("075-e2-lv1")
    const nex1 = createInstance(C075, sLv1.turn, coresForLv(C075, 1))
    sLv1.players.p1.field.nexuses.push(nex1)
    refreshLevelAsOverrides(sLv1)
    const host1 = putSpirit(sLv1, "p1", C014, 1)
    const opp1 = putSpirit(sLv1, "p2", VANILLA, 3)
    sLv1.players.p1.hand = [C019]
    assert(inOwnFlash(sLv1, () => handleAction(sLv1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId })) === null, "煌臨Lv1")
    assert(opp1.cores === 3, "075-e2: Lv1では発動しない")
}

console.log("=== 8. BS41-087 デスブレス（e1 相手バースト破棄・ライフ減少後妖蛇数ドロー＋コスト支払ってフラッシュ / e2 フラッシュコスト3以下コア→トラッシュ） ===")
{
    // e1: 相手によってバースト破棄されたとき条件無視で発動
    const sDisc = game("087-discard", "main")
    placeBurst(sDisc, "p2", C087)
    putSpirit(sDisc, "p2", C014, 1) // 妖蛇1
    putSpirit(sDisc, "p2", C019, 1) // 妖蛇2
    sDisc.players.p1.hand = [TEST_DISCARD_BURST]
    assert(act(sDisc, "p1", { type: "castMagic", handIndex: 0 }) === null, "相手バースト破棄")
    assert(sDisc.players.p2.hand.length === 2, "087-e1: 相手破棄時に条件無視で発動し妖蛇2体ぶん2ドロー")

    // 動かない: 自分の効果で破棄されたときは発動しない
    const sOwn = game("087-own", "main")
    sOwn.turnPlayer = "p2"
    placeBurst(sOwn, "p2", C087)
    putSpirit(sOwn, "p2", C014, 1)
    sOwn.players.p2.hand = [TEST_DISCARD_BURST_OWN]
    assert(act(sOwn, "p2", { type: "castMagic", handIndex: 0 }) === null, "自分バースト破棄")
    assert(sOwn.players.p2.hand.length === 0, "087-e1: 自分の破棄では発動しない")

    // e2: フラッシュ コスト3以下の相手スピリット/アルティメットすべてのコア1個ずつをトラッシュへ（コスト4以上は対象外）
    const sF = game("087-flash")
    const atk = putSpirit(sF, "p1", VANILLA, 1)
    const oppSp1 = putSpirit(sF, "p2", VANILLA, 2) // コスト1
    const oppUlt1 = putSpirit(sF, "p2", ULT1, 2) // コスト1 アルティメット
    const oppUlt4 = putSpirit(sF, "p2", ULT4, 2) // コスト4 アルティメット（対象外）
    const trashBefore = sF.players.p2.trashCores
    sF.players.p1.hand = [C087]
    assert(handleAction(sF, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(sF, "p2", { type: "pass" }) === null, "p1フラッシュ")
    assert(handleAction(sF, "p1", { type: "castMagic", handIndex: 0 }) === null, "デスブレスをフラッシュ使用")
    assert(oppSp1.cores === 1 && oppUlt1.cores === 1, "087-e2: コスト3以下のスピリット/アルティメットから1個ずつ除去")
    assert(oppUlt4.cores === 2, "087-e2: コスト4は対象外")
    assert(sF.players.p2.trashCores === trashBefore + 2, "087-e2: 取り除いたコアは相手のトラッシュへ")
}

console.log("=== 9. BS41-CP05 魔界七将ベルゼビート（e1 バースト呪鬼コスト合計13召喚＋召喚数コア除去＋召喚 / e2 Lv2-3魔界七将に紫シンボル+1） ===")
{
    const s = game("cp05-all")
    placeBurst(s, "p2", CP05)
    // トラッシュに呪鬼：C016(コスト4) x2 → 合計8<=13で2体召喚
    s.players.p2.trashCards = [C016, C016, VANILLA]
    const atk = putSpirit(s, "p1", VANILLA, 4)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    const beelz = s.players.p2.field.spirits.find((x) => x.cardId === CP05)
    assert(beelz !== undefined, "CP05-e1: ベルゼビート自身がバースト召喚された")
    assert(s.players.p2.field.spirits.filter((x) => x.cardId === C016).length === 2, "CP05-e1: トラッシュの呪鬼2体が召喚された")
    assert(atk.cores === 2, `CP05-e1: 召喚した2体ぶんで相手コア2個除去（残り=${atk.cores}）`)

    // e2: Lv2-3 自分の「魔界七将」すべてに紫シンボル+1 / Lv1では増えない
    const s2 = game("cp05-e2", "main")
    const bz = putSpirit(s2, "p1", CP05, coresForLv(CP05, 1))
    const desp = putSpirit(s2, "p1", DESPERADO, 1) // 魔界七将（元シンボル1）
    const nonMakai = putSpirit(s2, "p1", C016, 1) // 呪鬼だが魔界七将ではない（元シンボル1）
    void desp
    void nonMakai
    assert(countSymbols(s2.players.p1, ["purple"]) === 3, "CP05-e2: Lv1では追加されず3")
    bz.cores = coresForLv(CP05, 2)
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["purple"]) === 5, `CP05-e2: Lv2で魔界七将2体に紫シンボル+1ずつ（合計5、実際=${countSymbols(s2.players.p1, ["purple"])}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1889）")
