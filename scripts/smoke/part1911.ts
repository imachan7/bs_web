// smoke パート1911（BS42 u03：煌臨編 段3 白11枚・BS42-037, 039, 040, 041, 042, 043, 044, 084, 085, RV007, RV008。#1982）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS42_PLAN_white.md
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { countSymbols } from "../../shared/rules/symbols"
import { instBaseCost } from "../../shared/rules/level"

const C037 = "BS42-037" // 槍機士フンディング（白・コスト1・武装）
const C039 = "BS42-039" // ハンマー・コップ（白・コスト4・武装/機獣）
const C040 = "BS42-040" // 秩序の銃皇姫ジークリンデ（白・コスト4・機人/武装）
const C041 = "BS42-041" // 警邏機士コンバトゥール（白・コスト5・武装）
const C042 = "BS42-042" // 秩序軍オール・リフレクシオン（白・コスト5・武装）
const C043 = "BS42-043" // 秩序軍参謀エタ・マジョール（白・コスト5・武装）
const C044 = "BS42-044" // 秩序軍大佐オフィシ・エーレン（白・コスト7・武装）
const C084 = "BS42-084" // 荒涼たる岩山（白ネクサス・コスト4）
const C085 = "BS42-085" // 秩序軍 総司令部（白ネクサス・コスト5）
const RV007 = "BS42-RV007" // 神機レーヴァテイン（白・コスト3・武装）
const RV008 = "BS42-RV008" // 鎧神機ヴァルハランス（白・コスト6・武装）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（ブレイヴ・コスト5・合体条件コスト3以上）
const SHINJU_BRAVE = "SD39-011" // 煌龍銃剣ガンズ・バルムンク（白ブレイヴ・コスト6・神銃/武装）
const THOR = "BS02-X07" // 巨神機トール（白・コスト7）
const BIG = "BS41-058" // 煌天使スィーリエル（黄・コスト8・天霊）

const TEST_MILL_OWN = "TEST-BS42U03-MILL-OWN"
const TEST_MILL_OPP = "TEST-BS42U03-MILL-OPP"
CARD_DB.set(TEST_MILL_OWN, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OWN,
    name: "自分デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS42U03-MN-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
} as never)
CARD_DB.set(TEST_MILL_OPP, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OPP,
    name: "相手デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS42U03-MO-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "opponent", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C037).name === "槍機士フンディング" && getCard(C037).cost === 1, "037")
    assert(getCard(C039).name === "ハンマー・コップ" && getCard(C039).family.includes("機獣"), "039")
    assert(getCard(C040).name === "秩序の銃皇姫ジークリンデ" && getCard(C040).cost === 4, "040")
    assert(getCard(C041).name === "警邏機士コンバトゥール" && getCard(C041).cost === 5, "041")
    assert(getCard(C042).name === "秩序軍オール・リフレクシオン" && getCard(C042).family.includes("武装"), "042")
    assert(getCard(C043).name === "秩序軍参謀エタ・マジョール" && getCard(C043).cost === 5, "043")
    assert(getCard(C044).name === "秩序軍大佐オフィシ・エーレン" && getCard(C044).cost === 7, "044")
    assert(getCard(C084).name === "荒涼たる岩山" && getCard(C084).type === "nexus", "084")
    assert(getCard(C085).name === "秩序軍 総司令部" && getCard(C085).type === "nexus", "085")
    assert(getCard(RV007).name === "神機レーヴァテイン" && getCard(RV007).cost === 3, "RV007")
    assert(getCard(RV008).name === "鎧神機ヴァルハランス" && getCard(RV008).cost === 6, "RV008")
    assert(getCard(VANILLA).effects.length === 0 && getCard(BRAVE).type === "brave", "補助カード")
    assert(getCard(SHINJU_BRAVE).family.includes("神銃") && getCard(THOR).name === "巨神機トール", "神銃ブレイヴ/トール")
    const counts: Record<string, number> = {
        [C037]: 2, [C039]: 3, [C040]: 3, [C041]: 2, [C042]: 4, [C043]: 2,
        [C044]: 4, [C084]: 2, [C085]: 3, [RV007]: 3, [RV008]: 4,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function coresForLv(cardId: string, lv: number): number {
    const found = getCard(cardId).levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

// 相手アタック→パス→パス→自分のブロック宣言まで進める
function blockWith(s: GameState, attacker: ReturnType<typeof createInstance>, blocker: ReturnType<typeof createInstance>): void {
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュをパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手もパス")
    assert(handleAction(s, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
}

console.log("=== 1. BS42-037（e1 重装甲：紫 / e2 ソウルコアで重装甲：青） ===")
{
    const s = game("037")
    const sp = put(s, "p1", C037, coresForLv(C037, 1))
    assert(hasHeavyArmorAgainst(sp, ["purple"], s), "037-e1: 紫の重装甲")
    assert(!hasHeavyArmorAgainst(sp, ["red"], s), "037-e1: 赤には効かない")
    assert(!hasHeavyArmorAgainst(sp, ["blue"], s), "037-e2: ソウルコアが無ければ青は無い")
    sp.soulCoreOn = true
    refreshLevelAsOverrides(s)
    assert(hasHeavyArmorAgainst(sp, ["blue"], s), "037-e2: ソウルコアが置かれている間は青も得る")
}

console.log("=== 2. BS42-039（e1 アタック時 / e2 ブロック時 機獣にコア / e3 Lv2重ねるときバースト破棄） ===")
{
    const s = game("039-e1")
    const sp = put(s, "p1", C039, coresForLv(C039, 1))
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "039アタック")
    assert(sp.cores === coresForLv(C039, 1) + 1, "039-e1: 機獣（自身）にボイドからコア1個")

    const s2 = game("039-e2")
    s2.turnPlayer = "p2"
    const blocker = put(s2, "p1", C039, coresForLv(C039, 1))
    const attacker = put(s2, "p2", VANILLA, 1)
    blockWith(s2, attacker, blocker)
    assert(blocker.cores === coresForLv(C039, 1) + 1, "039-e2: ブロック時も機獣にコア1個")

    // e3: Lv2の039に042（武装）を重ねると相手バーストを破棄。042-e2で相手ネクサスもデッキの下へ
    const s3 = game("039-e3")
    const host = put(s3, "p1", C039, coresForLv(C039, 2))
    put(s3, "p2", C084, 0)
    placeBurst(s3, "p2", VANILLA)
    s3.players.p1.hand = [C042]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "042を039に煌臨")
    assert(host.cardId === C042, "重なった")
    assert(!s3.players.p2.burstSet && s3.players.p2.trashCards.includes(VANILLA), "039-e3: 相手バースト1つを破棄")
    assert(s3.players.p2.field.nexuses.length === 0 && s3.players.p2.deck[s3.players.p2.deck.length - 1] === C084, "042-e2: 煌臨時に相手ネクサスをデッキの下へ")
    // 動かない: Lv1では破棄しない
    const s4 = game("039-e3-lv1")
    const host1 = put(s4, "p1", C039, coresForLv(C039, 1))
    placeBurst(s4, "p2", VANILLA)
    s4.players.p1.hand = [C042]
    openOwnFlash(s4)
    assert(handleAction(s4, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId }) === null, "Lv1の039に煌臨")
    assert(s4.players.p2.burstSet, "039-e3: Lv1ではバーストを破棄しない")
}

console.log("=== 3. BS42-040（e1 重装甲：紫/白 / e2 Lv2アタックステップでコスト6 / e3 Lv2アタック時3枚破棄＋バースト破棄できる） ===")
{
    const s = game("040-e1-e2")
    const sp = put(s, "p1", C040, coresForLv(C040, 2))
    assert(hasHeavyArmorAgainst(sp, ["purple"], s) && hasHeavyArmorAgainst(sp, ["white"], s), "040-e1: 紫/白の重装甲")
    assert(!hasHeavyArmorAgainst(sp, ["red"], s), "040-e1: 赤には効かない")
    assert(instBaseCost(sp) === 6, "040-e2: アタックステップ中Lv2はコスト6")
    const sMain = game("040-e2-main", "main")
    const spMain = put(sMain, "p1", C040, coresForLv(C040, 2))
    assert(instBaseCost(spMain) === 4, "040-e2: メインステップではコスト4")
    const sLv1 = game("040-e2-lv1")
    const spLv1 = put(sLv1, "p1", C040, coresForLv(C040, 1))
    assert(instBaseCost(spLv1) === 4, "040-e2: Lv1ではコスト6にならない")

    const s3 = game("040-e3")
    const atk = put(s3, "p1", C040, coresForLv(C040, 2))
    placeBurst(s3, "p2", VANILLA)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "040アタック")
    assert(s3.players.p1.trashCards.length === 3, "040-e3: デッキを上から3枚破棄")
    assert(!s3.players.p2.burstSet, "040-e3: さらに相手バーストを破棄（非対話は破棄を選ぶ）")
    // 動かない: Lv1では破棄しない
    const s4 = game("040-e3-lv1")
    const atk1 = put(s4, "p1", C040, coresForLv(C040, 1))
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "Lv1アタック")
    assert(s4.players.p1.trashCards.length === 0, "040-e3: Lv1では破棄しない")
    // 任意: 対話ではバースト破棄を断れる
    const s5 = game("040-e3-decline", "attack", true)
    const atk5 = put(s5, "p1", C040, coresForLv(C040, 2))
    placeBurst(s5, "p2", VANILLA)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "040アタック（対話）")
    assert(s5.pendingChoice?.options?.includes("破棄しない") === true, "040-e3: 破棄するかどうか聞かれる")
    assert(handleAction(s5, "p1", { type: "resolveChoice", option: "破棄しない" }) === null, "破棄しないを選ぶ")
    assert(s5.players.p2.burstSet, "040-e3: 断ればバーストは残る")
    assert(s5.players.p1.trashCards.length === 3, "040-e3: 3枚破棄は強制のまま")
}

console.log("=== 4. BS42-041（e1 召喚時バウンス / e2 Lv2ブロック時コア＋回復） ===")
{
    const s = game("041-e1", "main")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C041]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "041を召喚")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "041-e1: 相手スピリット1体を手札に戻す")

    const s2 = game("041-e2")
    s2.turnPlayer = "p2"
    const blocker = put(s2, "p1", C041, coresForLv(C041, 2))
    const attacker = put(s2, "p2", VANILLA, 1)
    blockWith(s2, attacker, blocker)
    assert(blocker.cores === coresForLv(C041, 2) + 1, "041-e2: ボイドからコア1個を置く")
    assert(!blocker.isRested, "041-e2: 回復する")
    // 動かない: Lv1では起きない
    const s3 = game("041-e2-lv1")
    s3.turnPlayer = "p2"
    const blocker1 = put(s3, "p1", C041, coresForLv(C041, 1))
    const attacker3 = put(s3, "p2", VANILLA, 1)
    blockWith(s3, attacker3, blocker1)
    assert(blocker1.cores === coresForLv(C041, 1) && blocker1.isRested, "041-e2: Lv1ではコアも回復も無い")
}

console.log("=== 5. BS42-042（e1 煌臨：武装/神銃 / e3 アタック時ネクサス戻し / e4 煌臨中Lv2合体すべてに重装甲） ===")
{
    const s = game("042-e1")
    const badHost = put(s, "p1", VANILLA, 1) // 地竜
    const host = put(s, "p1", C037, coresForLv(C037, 2)) // 武装
    s.players.p1.hand = [C042]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "042-e1: 武装/神銃でなければ煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "042-e1: 武装に煌臨")
    assert(host.cardId === C042 && host.kourinOrigins?.[0] === C037, "重なった")

    const s3 = game("042-e3")
    const atk = put(s3, "p1", C042, coresForLv(C042, 1))
    put(s3, "p2", C084, 0)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "042アタック")
    assert(s3.players.p2.field.nexuses.length === 0 && s3.players.p2.deck[s3.players.p2.deck.length - 1] === C084, "042-e3: アタック時も相手ネクサスをデッキの下へ")

    // e4: 煌臨中Lv2の042がいる間、自分の合体スピリットすべてに重装甲：紫/白/黄
    const s4 = game("042-e4", "main")
    put(s4, "p1", C042, coresForLv(C042, 2), [C037])
    const ally = put(s4, "p1", C041, coresForLv(C041, 1))
    const brave = put(s4, "p1", BRAVE, 1)
    const lone = put(s4, "p1", C037, coresForLv(C037, 1))
    assert(handleAction(s4, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: ally.instanceId }) === null, "味方を合体させる")
    refreshLevelAsOverrides(s4)
    assert(hasHeavyArmorAgainst(ally, ["purple"], s4) && hasHeavyArmorAgainst(ally, ["white"], s4) && hasHeavyArmorAgainst(ally, ["yellow"], s4), "042-e4: 合体スピリットに重装甲：紫/白/黄")
    assert(!hasHeavyArmorAgainst(ally, ["red"], s4), "042-e4: 赤は付かない")
    assert(!hasHeavyArmorAgainst(lone, ["yellow"], s4), "042-e4: 合体していないスピリットには付かない")
    // 動かない: 煌臨中でなければ付かない
    const s5 = game("042-e4-no-origin", "main")
    put(s5, "p1", C042, coresForLv(C042, 2))
    const ally5 = put(s5, "p1", C041, coresForLv(C041, 1))
    const brave5 = put(s5, "p1", BRAVE, 1)
    assert(handleAction(s5, "p1", { type: "combineBrave", braveInstanceId: brave5.instanceId, hostInstanceId: ally5.instanceId }) === null, "味方を合体させる2")
    refreshLevelAsOverrides(s5)
    assert(!hasHeavyArmorAgainst(ally5, ["yellow"], s5), "042-e4: 煌臨中でなければ付かない")
    // 動かない: Lv1では付かない
    const s6 = game("042-e4-lv1", "main")
    put(s6, "p1", C042, coresForLv(C042, 1), [C037])
    const ally6 = put(s6, "p1", C041, coresForLv(C041, 1))
    const brave6 = put(s6, "p1", BRAVE, 1)
    assert(handleAction(s6, "p1", { type: "combineBrave", braveInstanceId: brave6.instanceId, hostInstanceId: ally6.instanceId }) === null, "味方を合体させる3")
    refreshLevelAsOverrides(s6)
    assert(!hasHeavyArmorAgainst(ally6, ["yellow"], s6), "042-e4: Lv1では付かない")
}

console.log("=== 6. BS42-043（e1 アタックステップ開始時 神銃ブレイヴ無償召喚→非煌臨中をデッキの下 / e2 合体時Lv2重装甲） ===")
{
    const s = game("043-e1", "main")
    put(s, "p1", C043, coresForLv(C043, 1))
    const opp = put(s, "p2", VANILLA, 1)
    const oppKourin = put(s, "p2", VANILLA, 1, [VANILLA])
    s.players.p1.hand = [SHINJU_BRAVE]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const braveOut = s.players.p1.field.spirits.some((x) => x.cardId === SHINJU_BRAVE)
        || s.players.p1.field.combinedBraves.some((x) => x.cardId === SHINJU_BRAVE)
    assert(braveOut, "043-e1: 神銃ブレイヴをコストを支払わずに召喚")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "043-e1: 煌臨中ではない相手スピリットをデッキの下へ")
    assert(s.players.p2.field.spirits.includes(oppKourin), "043-e1: 煌臨中の相手スピリットは戻さない")
    // 動かない: 手札に神銃ブレイヴが無ければ戻さない
    const s2 = game("043-e1-none", "main")
    put(s2, "p1", C043, coresForLv(C043, 1))
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ2")
    assert(s2.players.p2.field.spirits.includes(opp2), "043-e1: 召喚しなければ戻さない")

    const s3 = game("043-e2", "main")
    const sp = put(s3, "p1", C043, coresForLv(C043, 2))
    assert(!hasHeavyArmorAgainst(sp, ["red"], s3), "043-e2: 合体していなければ重装甲は無い")
    const brave = put(s3, "p1", BRAVE, 1)
    assert(handleAction(s3, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: sp.instanceId }) === null, "043を合体させる")
    refreshLevelAsOverrides(s3)
    assert(hasHeavyArmorAgainst(sp, ["red"], s3) && hasHeavyArmorAgainst(sp, ["yellow"], s3) && hasHeavyArmorAgainst(sp, ["blue"], s3), "043-e2: 合体時Lv2は重装甲：赤/黄/青")
}

console.log("=== 7. BS42-044（e1 煌臨：白＆コスト4以上 / e2 煌臨時 / e3 アタック時 ターン1回3枚破棄で回復 / e4 合体時Lv2アタック時バウンス） ===")
{
    const s = game("044-e1-e2")
    const cheapWhite = put(s, "p1", C037, coresForLv(C037, 2)) // 白・コスト1
    const host = put(s, "p1", C040, coresForLv(C040, 2)) // 白・コスト4
    host.isRested = true
    s.players.p1.hand = [C044]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cheapWhite.instanceId }) !== null, "044-e1: コスト4未満には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "044-e1: 白コスト4以上に煌臨")
    assert(host.cardId === C044, "重なった")
    assert(s.players.p1.trashCards.length === 3, "044-e2: 煌臨時にデッキを上から3枚破棄")
    assert(!host.isRested, "044-e2: 回復した")

    const s3 = game("044-e3")
    const atk = put(s3, "p1", C044, coresForLv(C044, 1))
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "044アタック")
    assert(s3.players.p1.trashCards.length === 3 && !atk.isRested, "044-e3: アタック時に3枚破棄して回復")
    // バトルを終えてもう一度アタックしても、ターンに1回なので破棄しない
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "044再アタック")
    assert(s3.players.p1.trashCards.length === 3, "044-e3: ターンに1回なので2回目は破棄しない")

    const s4 = game("044-e4", "main")
    const sp4 = put(s4, "p1", C044, coresForLv(C044, 2))
    const brave4 = put(s4, "p1", BRAVE, 1)
    assert(handleAction(s4, "p1", { type: "combineBrave", braveInstanceId: brave4.instanceId, hostInstanceId: sp4.instanceId }) === null, "044を合体させる")
    const opp4 = put(s4, "p2", VANILLA, 1)
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: sp4.instanceId }) === null, "合体044アタック")
    assert(!s4.players.p2.field.spirits.includes(opp4) && s4.players.p2.hand.includes(VANILLA), "044-e4: 合体時Lv2アタック時に相手スピリットを手札へ")
}

console.log("=== 8. BS42-084（e1 アタックステップ紫/白BP+3000 / e2 Lv2メインで紫シンボル追加） ===")
{
    const s = game("084-e1")
    put(s, "p1", C084, coresForLv(C084, 1))
    const white = put(s, "p1", C037, coresForLv(C037, 1)) // BP2000
    const red = put(s, "p1", VANILLA, 1) // BP1000
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", white) === 5000, "084-e1: 白スピリットすべてBP+3000")
    assert(effectiveBp(s, "p1", red) === 1000, "084-e1: 赤スピリットには掛からない")
    const sMain = game("084-e1-main", "main")
    put(sMain, "p1", C084, coresForLv(C084, 1))
    const whiteMain = put(sMain, "p1", C037, coresForLv(C037, 1))
    refreshLevelAsOverrides(sMain)
    assert(effectiveBp(sMain, "p1", whiteMain) === 2000, "084-e1: メインステップでは掛からない")

    const s2 = game("084-e2", "main")
    put(s2, "p1", C084, coresForLv(C084, 2))
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["purple"]) === 1, "084-e2: Lv2自分のメインで紫シンボル1つ追加")
    const s3 = game("084-e2-attack")
    put(s3, "p1", C084, coresForLv(C084, 2))
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["purple"]) === 0, "084-e2: アタックステップでは追加されない")
    const s4 = game("084-e2-lv1", "main")
    put(s4, "p1", C084, coresForLv(C084, 1))
    refreshLevelAsOverrides(s4)
    assert(countSymbols(s4.players.p1, ["purple"]) === 0, "084-e2: Lv1では追加されない")
}

console.log("=== 9. BS42-085（e1 破棄されたら無償配置 / e2 相手アタック時 秩序を回復 / e3 Lv2相手の破棄効果無効） ===")
{
    const s = game("085-e1-own", "main")
    s.players.p1.deck = [C085, VANILLA, VANILLA]
    s.players.p1.hand = [TEST_MILL_OWN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "自分のデッキを1枚破棄")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === C085), "085-e1: 自分の破棄でも無償配置")
    const sOpp = game("085-e1-opp", "main")
    sOpp.players.p2.deck = [C085, VANILLA, VANILLA]
    sOpp.players.p1.hand = [TEST_MILL_OPP]
    assert(act(sOpp, "p1", { type: "castMagic", handIndex: 0 }) === null, "相手のデッキを1枚破棄")
    assert(sOpp.players.p2.field.nexuses.some((x) => x.cardId === C085), "085-e1: 相手の破棄でも無償配置")

    const s2 = game("085-e2")
    s2.turnPlayer = "p2"
    put(s2, "p1", C085, coresForLv(C085, 1))
    const chitsujo = put(s2, "p1", C042, coresForLv(C042, 1)) // 秩序軍
    chitsujo.isRested = true
    const other = put(s2, "p1", VANILLA, 1)
    other.isRested = true
    const attacker = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(!chitsujo.isRested, "085-e2: カード名に「秩序」を含む自分のスピリットを回復")
    assert(other.isRested, "085-e2: 秩序を含まないスピリットは回復しない")

    const s3 = game("085-e3", "main")
    put(s3, "p1", C085, coresForLv(C085, 2))
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    s3.players.p2.hand = [TEST_MILL_OPP]
    s3.turnPlayer = "p2"
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がデッキ破棄効果を使う")
    assert(s3.players.p1.deck.length === 3 && s3.players.p1.trashCards.length === 0, "085-e3: Lv2では相手のデッキ破棄効果で破棄されない")
    const s4 = game("085-e3-lv1", "main")
    put(s4, "p1", C085, coresForLv(C085, 1))
    s4.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    s4.players.p2.hand = [TEST_MILL_OPP]
    s4.turnPlayer = "p2"
    assert(act(s4, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がデッキ破棄効果を使う2")
    assert(s4.players.p1.deck.length === 2, "085-e3: Lv1では破棄される")
}

console.log("=== 10. BS42-RV007（e1 疲労時コスト5以下バウンス / e2-e3 トール・ヴァルハランス勝利で回復） ===")
{
    const s = game("rv007-e1")
    const sp = put(s, "p1", RV007, coresForLv(RV007, 1))
    const opp = put(s, "p2", VANILLA, 1) // コスト1
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "RV007アタック（疲労）")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "RV007-e1: 疲労したときコスト5以下の相手スピリットを手札へ")
    // 動かない: コスト6以上は戻さない
    const s2 = game("rv007-e1-cost")
    const sp2 = put(s2, "p1", RV007, coresForLv(RV007, 1))
    const big = put(s2, "p2", BIG, coresForLv(BIG, 1)) // コスト8
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "RV007アタック2")
    assert(s2.players.p2.field.spirits.includes(big), "RV007-e1: コスト6以上は戻さない")

    // e2: 巨神機トールがBPを比べ相手スピリットだけを破壊したら回復
    const s3 = game("rv007-e2")
    const sp3 = put(s3, "p1", RV007, coresForLv(RV007, 2))
    sp3.isRested = true
    const thor = put(s3, "p1", THOR, coresForLv(THOR, 3)) // BP8000
    const blocker3 = put(s3, "p2", VANILLA, 1) // BP1000
    assert(handleAction(s3, "p1", { type: "attack", instanceId: thor.instanceId }) === null, "トールアタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blocker3.instanceId }) === null, "ブロック")
    for (let i = 0; i < 8 && s3.battle; i++) {
        const pid = s3.priorityPlayer
        if (!pid) break
        handleAction(s3, pid, { type: "pass" })
    }
    assert(!s3.players.p2.field.spirits.includes(blocker3), "ブロッカーは破壊された")
    assert(!sp3.isRested, "RV007-e2: トールの勝利で回復した")
    // e3: 鎧神機ヴァルハランス（RV008）でも回復。Lv1では回復しない
    const s4 = game("rv007-e3")
    const sp4 = put(s4, "p1", RV007, coresForLv(RV007, 2))
    sp4.isRested = true
    const val = put(s4, "p1", RV008, coresForLv(RV008, 1)) // BP6000
    const blocker4 = put(s4, "p2", VANILLA, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: val.instanceId }) === null, "ヴァルハランスアタック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s4, "p2", { type: "block", instanceId: blocker4.instanceId }) === null, "ブロック")
    for (let i = 0; i < 8 && s4.battle; i++) {
        const pid = s4.priorityPlayer
        if (!pid) break
        handleAction(s4, pid, { type: "pass" })
    }
    assert(!sp4.isRested, "RV007-e3: ヴァルハランスの勝利で回復した")
    const s5 = game("rv007-e2-lv1")
    const sp5 = put(s5, "p1", RV007, coresForLv(RV007, 1))
    sp5.isRested = true
    const thor5 = put(s5, "p1", THOR, coresForLv(THOR, 3))
    const blocker5 = put(s5, "p2", VANILLA, 1)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: thor5.instanceId }) === null, "トールアタック2")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s5, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s5, "p2", { type: "block", instanceId: blocker5.instanceId }) === null, "ブロック")
    for (let i = 0; i < 8 && s5.battle; i++) {
        const pid = s5.priorityPlayer
        if (!pid) break
        handleAction(s5, pid, { type: "pass" })
    }
    assert(sp5.isRested, "RV007-e2: Lv1では回復しない")
}

console.log("=== 11. BS42-RV008（e1 重装甲：∞ / e2 Lv2疲労ブロック / e3 アタック時 / e4 ブロック時 武装1枚につきBP+3000） ===")
{
    const s = game("rv008-e1")
    const sp = put(s, "p1", RV008, coresForLv(RV008, 1))
    assert(!hasHeavyArmorAgainst(sp, ["white"], s), "RV008-e1: 相手フィールドにシンボルが無ければ効かない")
    put(s, "p2", C037, coresForLv(C037, 1)) // 白シンボル
    refreshLevelAsOverrides(s)
    assert(hasHeavyArmorAgainst(sp, ["white"], s), "RV008-e1: 相手フィールドのシンボルの色（白）の重装甲")
    assert(!hasHeavyArmorAgainst(sp, ["purple"], s), "RV008-e1: 相手に無い色には効かない")

    const s2 = game("rv008-e2")
    s2.turnPlayer = "p2"
    const blocker = put(s2, "p1", RV008, coresForLv(RV008, 2))
    blocker.isRested = true
    const attacker = put(s2, "p2", VANILLA, 1)
    blockWith(s2, attacker, blocker)
    assert(s2.battle?.blockerInstanceId === blocker.instanceId, "RV008-e2: Lv2は疲労状態でブロックできる")
    const s3 = game("rv008-e2-lv1")
    s3.turnPlayer = "p2"
    const blocker1 = put(s3, "p1", RV008, coresForLv(RV008, 1))
    blocker1.isRested = true
    const attacker3 = put(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "相手アタック")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p1", { type: "block", instanceId: blocker1.instanceId }) !== null, "RV008-e2: Lv1は疲労状態でブロックできない")

    const s4 = game("rv008-e3")
    const atk = put(s4, "p1", RV008, coresForLv(RV008, 3)) // BP10000
    s4.players.p1.deck = [C037, VANILLA, C039, VANILLA] // 武装スピリット2枚＋地竜1枚
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV008アタック")
    assert(s4.players.p1.trashCards.length === 3, "RV008-e3: デッキを上から3枚破棄")
    assert(effectiveBp(s4, "p1", atk) === 16000, "RV008-e3: 武装スピリット2枚ぶんBP+6000")

    const s5 = game("rv008-e4")
    s5.turnPlayer = "p2"
    const blk = put(s5, "p1", RV008, coresForLv(RV008, 3))
    s5.players.p1.deck = [C037, VANILLA, VANILLA, VANILLA] // 武装スピリット1枚
    const attacker5 = put(s5, "p2", VANILLA, 1)
    blockWith(s5, attacker5, blk)
    assert(s5.players.p1.trashCards.length === 3, "RV008-e4: ブロック時も3枚破棄")
    assert(effectiveBp(s5, "p1", blk) === 13000, "RV008-e4: 武装スピリット1枚ぶんBP+3000")
}

console.log("=== レビューで直した点：044 の「ターンに1回」は煌臨時とアタック時で合わせて1回 ===")
{
    const s = game("044-once-shared")
    const base = put(s, "p1", C041, 1) // 白・コスト5
    s.players.p1.hand = [C044]
    s.players.p1.reserve = 5
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const deck0 = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "アタック中に《煌臨》した")
    assert(s.players.p1.deck.length === deck0 - 3 && !base.isRested, "煌臨時：3枚破棄して回復した")
    for (let k = 0; k < 6 && s.battle; k++) {
        if (s.isFlashTiming) handleAction(s, s.priorityPlayer!, { type: "pass" })
        else handleAction(s, "p2", { type: "takeLife" })
    }
    assert(s.battle === null, "バトルが終わった")
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "同じターンにもう1度アタックした")
    assert(s.players.p1.deck.length === deck0 - 3 && base.isRested, `アタック時：もう使えない（デッキ ${deck0 - 3} 枚のまま。実際 ${s.players.p1.deck.length}）`)
}

console.log("=== レビューで直した点：「追加できる」は、足せるカードが1枚だけでも断れる（トラッシュ・手札） ===")
for (const [from, seed] of [["trash", "decline-trash"], ["hand", "decline-hand"]] as const) {
    const s = game(seed, "attack", true)
    const host = put(s, "p1", C041, 1)
    if (from === "trash") s.players.p1.trashCards = [VANILLA]
    else s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", host, { type: "moveKourinOrigin", optional: true, source: { from: [from], pick: { cardType: "spirit" }, count: { kind: "exact", count: 1 } }, dest: { to: "kourinOrigin", host: "self" } })
    assert(s.pendingChoice?.optional === true, `${from}：1枚だけでも聞かれ、断れる`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null && !host.kourinOrigins?.length, `${from}：断ると追加されない`)
}

console.log("すべてのチェックに合格しました 🎉（part1911）")
