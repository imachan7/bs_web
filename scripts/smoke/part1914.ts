// smoke パート1914（BS42 u06：煌臨編 段3 SD40・SD41の13枚。#1982）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS42_PLAN_sd.md
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"

const S002 = "SD40-002" // 焔三忍 発破のカヤク（赤・コスト3・忍風/武竜）
const S003 = "SD40-003" // 焔三忍 大手裏剣のイザヨイ（赤・コスト4・忍風/武竜）
const S005 = "SD40-005" // 風魔カキツブリ（緑・コスト2・忍風/爪鳥）
const S006 = "SD40-006" // 風魔イカルガ（緑・コスト3・忍風/爪鳥）
const S007 = "SD40-007" // 異牙忍タチカゲ（緑・コスト3・忍風/剣獣）
const S008 = "SD40-008" // 忍刀・裏炎陽（赤ブレイヴ・コスト4・剣刃/忍風）
const SX02 = "SD40-X02" // 四十四代目異牙忍頭首シシノビ（赤/緑・コスト7・忍風/皇獣/剣獣）
const T001 = "SD41-001" // デスリターナー（紫・コスト2・呪鬼）
const T003 = "SD41-003" // スモッグハンド（紫・コスト3・霊獣）
const T004 = "SD41-004" // 魔界兵カースソーズマン（紫・コスト3・呪鬼）
const T005 = "SD41-005" // ジャッガス（紫・コスト4・霊獣）
const T006 = "SD41-006" // 魔界竜鬼ダークヴルム（紫・コスト4・星竜/呪鬼）
const TX02 = "SD41-X02" // 魔界元帥ブルグハーツ（紫・コスト12・呪鬼）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（ブレイヴ・コスト5・合体条件コスト3以上）
const NEXUS3 = "BS29-071" // 剣帝眠る霊廟（青ネクサス・コスト3）
const NINPU = "SD31-001" // 甲蛾忍ノミカゲ（緑・コスト1・忍風）
const ACCEL = "BS37-013" // クルセイダードラゴン（紫・コスト1・アクセル）
const SUPER_ARMOR = "BSC20-011" // 機巧武者ザンテツ（コスト3・超装甲：赤）
const PURPLE1 = "BS33-011" // ほねずみ（紫・コスト1）
const SYMBOL2 = "BS04-010" // 雷帝エール・クレル（赤・コスト6・シンボル2つ）
const HOST5000 = "BS42-063" // 龍皇海賊団 航海士のラブ（青・コスト3・Lv2 BP5000）

const T_DESTROY = "TEST-BS42U06-DESTROY"
CARD_DB.set(T_DESTROY, {
    ...getCard("BS01-115"), cardId: T_DESTROY, name: "破壊テスト", cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-BS42U06-DE-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(S002).name === "焔三忍 発破のカヤク" && getCard(S002).family.includes("忍風"), "SD40-002")
    assert(getCard(S003).name === "焔三忍 大手裏剣のイザヨイ" && getCard(S003).cost === 4, "SD40-003")
    assert(getCard(S005).name === "風魔カキツブリ" && getCard(S005).cost === 2, "SD40-005")
    assert(getCard(S006).name === "風魔イカルガ" && getCard(S006).cost === 3, "SD40-006")
    assert(getCard(S007).name === "異牙忍タチカゲ" && getCard(S007).cost === 3, "SD40-007")
    assert(getCard(S008).name === "忍刀・裏炎陽" && getCard(S008).type === "brave", "SD40-008")
    assert(getCard(SX02).name === "四十四代目異牙忍頭首シシノビ" && getCard(SX02).cost === 7, "SD40-X02")
    assert(getCard(T001).name === "デスリターナー" && getCard(T001).cost === 2, "SD41-001")
    assert(getCard(T003).name === "スモッグハンド" && getCard(T003).cost === 3, "SD41-003")
    assert(getCard(T004).name === "魔界兵カースソーズマン" && getCard(T004).family.includes("呪鬼"), "SD41-004")
    assert(getCard(T005).name === "ジャッガス" && getCard(T005).cost === 4, "SD41-005")
    assert(getCard(T006).name === "魔界竜鬼ダークヴルム" && getCard(T006).cost === 4, "SD41-006")
    assert(getCard(TX02).name === "魔界元帥ブルグハーツ" && getCard(TX02).cost === 12, "SD41-X02")
    assert(getCard(NINPU).family.includes("忍風") && getCard(PURPLE1).colors.includes("purple"), "補助カード")
    const counts: Record<string, number> = {
        [S002]: 2, [S003]: 3, [S005]: 1, [S006]: 2, [S007]: 2, [S008]: 2, [SX02]: 3,
        [T001]: 1, [T003]: 1, [T004]: 1, [T005]: 2, [T006]: 2, [TX02]: 2,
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
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineDirect(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string): void {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

console.log("=== 1. SD40-002（e1 召喚時 ブレイヴBP無視でBP5000以下破壊してドロー / e2 緑としても扱う） ===")
{
    const s = game("s002", "main")
    const host = put(s, "p2", HOST5000, coresForLv(HOST5000, 2)) // BP5000
    combineDirect(s, "p2", host, BRAVE) // 合体BPは8000
    s.players.p1.hand = [S002]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-002を召喚")
    assert(!s.players.p2.field.spirits.includes(host), "SD40-002-e1: ブレイヴのBP+を無視してBP5000以下を破壊")
    assert(s.players.p1.hand.length === 1, "SD40-002-e1: デッキから1枚ドロー")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === S002)!
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["green"]) === 1, "SD40-002-e2: シンボルは緑としても扱う")
    assert(countSymbols(s.players.p1, ["red"]) === 1, "SD40-002-e2: 赤のシンボルも残る")
    assert(sp !== undefined, "場にいる")
    const s2 = game("s002-big", "main")
    const big = put(s2, "p2", SYMBOL2, coresForLv(SYMBOL2, 2)) // BP8000
    s2.players.p1.hand = [S002]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-002を召喚2")
    assert(s2.players.p2.field.spirits.includes(big), "SD40-002-e1: BP5000を超える相手は破壊しない")
    assert(s2.players.p1.hand.length === 0, "SD40-002-e1: 破壊できなければドローしない")
}

console.log("=== 2. SD40-003（e1 アクセルでシンボル2つ以上破壊→手元 / e2 召喚時・e3 破壊時に忍風を無償召喚） ===")
{
    const s = game("s003-e1")
    const opp = put(s, "p2", SYMBOL2, coresForLv(SYMBOL2, 1))
    const opp1 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [S003]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD40-003-e1" }) === null, "SD40-003-e1: アクセルを使用")
    assert(!s.players.p2.field.spirits.includes(opp), "SD40-003-e1: シンボル2つ以上の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.includes(opp1), "SD40-003-e1: シンボル1つの相手は破壊しない")
    assert(s.players.p1.tegamoto.includes(S003), "SD40-003-e1: オープンして手元に置く")

    const s2 = game("s003-e2", "main")
    s2.players.p1.hand = [S003, NINPU]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-003を召喚")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === NINPU), "SD40-003-e2: 召喚時に忍風をコストを支払わずに召喚")
    const s3 = game("s003-e3", "main")
    const sp3 = put(s3, "p1", S003, coresForLv(S003, 1))
    s3.players.p1.hand = [NINPU]
    s3.turnPlayer = "p2"
    s3.players.p2.hand = [T_DESTROY]
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が破壊効果")
    assert(!s3.players.p1.field.spirits.includes(sp3), "SD40-003は破壊された")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === NINPU), "SD40-003-e3: 破壊時にも忍風をコストを支払わずに召喚")
}

console.log("=== 3. SD40-005（e1 アクセル持ち／ソウルコア忍風のアタックで疲労した相手を手札へ） ===")
{
    const s = game("s005-accel")
    put(s, "p1", S005, coresForLv(S005, 1))
    const accel = put(s, "p1", ACCEL, 1)
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: accel.instanceId }) === null, "アクセル持ちがアタック")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "SD40-005-e1: 疲労状態の相手スピリットを手札に戻す")
    const s2 = game("s005-soul")
    put(s2, "p1", S005, coresForLv(S005, 1))
    const ninpu = put(s2, "p1", NINPU, 1)
    ninpu.soulCoreOn = true
    s2.players.p1.soulCore = { zone: "instance", instanceId: ninpu.instanceId }
    const opp2 = put(s2, "p2", VANILLA, 1)
    opp2.isRested = true
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ninpu.instanceId }) === null, "ソウルコア忍風がアタック")
    assert(!s2.players.p2.field.spirits.includes(opp2), "SD40-005-e1: ソウルコアが置かれた忍風のアタックでも戻す")
    const s3 = game("s005-none")
    put(s3, "p1", S005, coresForLv(S005, 1))
    const plain = put(s3, "p1", NINPU, 1) // ソウルコアなし・アクセルなし
    const opp3 = put(s3, "p2", VANILLA, 1)
    opp3.isRested = true
    assert(handleAction(s3, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "通常の忍風がアタック")
    assert(s3.players.p2.field.spirits.includes(opp3), "SD40-005-e1: アクセルもソウルコアも無ければ戻さない")
    const s4 = game("s005-ready")
    put(s4, "p1", S005, coresForLv(S005, 1))
    const accel4 = put(s4, "p1", ACCEL, 1)
    const opp4 = put(s4, "p2", VANILLA, 1) // 回復状態
    assert(handleAction(s4, "p1", { type: "attack", instanceId: accel4.instanceId }) === null, "アクセル持ちがアタック2")
    assert(s4.players.p2.field.spirits.includes(opp4), "SD40-005-e1: 回復状態の相手は戻さない")
}

console.log("=== 4. SD40-006（e1 神速 / e2 召喚時コア＋効果召喚なら忍風を回復） ===")
{
    const s = game("s006-e1")
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [S006]
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, cores: 1 }) === null, "SD40-006-e1: 神速で召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === S006), "SD40-006-e1: 場に出た")
    assert(s.players.p1.reserve < reserveBefore, "SD40-006-e1: リザーブから支払う")

    const s2 = game("s006-e2", "main")
    const ally = put(s2, "p1", NINPU, 1)
    ally.isRested = true
    const coresBefore = ally.cores
    s2.players.p1.hand = [S006]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-006を通常召喚")
    const total = s2.players.p1.field.spirits.reduce((a, x) => a + x.cores, 0)
    assert(total === coresBefore + 1 + 1, "SD40-006-e2: ボイドからコア1個を自分のスピリットに置く")
    assert(ally.isRested, "SD40-006-e2: 通常召喚では忍風を回復させない")
    const s3 = game("s006-e2-effect")
    s3.turnPlayer = "p2"
    const ally3 = put(s3, "p1", NINPU, 1)
    ally3.isRested = true
    const attacker3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [S006]
    assert(handleAction(s3, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "相手アタック2")
    assert(handleAction(s3, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, cores: 1 }) === null, "神速で召喚")
    assert(!ally3.isRested, "SD40-006-e2: 効果で召喚されていたら忍風を回復させる")
}

console.log("=== 5. SD40-007（e1 召喚時コア / e2 赤としても扱う） ===")
{
    const s = game("s007", "main")
    s.players.p1.hand = [S007]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-007を召喚")
    const total = s.players.p1.field.spirits.reduce((a, x) => a + x.cores, 0)
    assert(total === 2, "SD40-007-e1: ボイドからコア1個を自分のスピリットに置く")
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 1, "SD40-007-e2: シンボルは赤としても扱う")
    assert(countSymbols(s.players.p1, ["green"]) === 1, "SD40-007-e2: 緑のシンボルも残る")
}

console.log("=== 6. SD40-008（e1 アクセルで忍風を手札へ→手元 / e2 召喚時に超装甲かネクサスを破壊） ===")
{
    const s = game("s008-e1", "main")
    s.players.p1.deck = [VANILLA, NINPU, VANILLA, VANILLA]
    s.players.p1.hand = [S008]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD40-008-e1" }) === null, "SD40-008-e1: アクセルを使用")
    assert(s.players.p1.hand.includes(NINPU), "SD40-008-e1: オープンした中の忍風を手札に加える")
    assert(s.players.p1.trashCards.includes(VANILLA), "SD40-008-e1: 残ったカードは破棄する")
    assert(s.players.p1.tegamoto.includes(S008), "SD40-008-e1: オープンして手元に置く")

    const s2 = game("s008-e2-armor", "main")
    const opp = put(s2, "p2", SUPER_ARMOR, 1)
    put(s2, "p2", NEXUS3, 0)
    s2.players.p1.hand = [S008]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-008を召喚")
    assert(!s2.players.p2.field.spirits.includes(opp), "SD40-008-e2: 超装甲を持つ相手スピリットを破壊する")
    const s3 = game("s008-e2-nexus", "main")
    const nex = put(s3, "p2", NEXUS3, 0)
    s3.players.p1.hand = [S008]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "SD40-008を召喚2")
    assert(!s3.players.p2.field.nexuses.includes(nex), "SD40-008-e2: 相手のネクサスを破壊する")
}

console.log("=== 7. SD40-X02（e1 ライフ減少後バーストで4体破壊→召喚 / e2-e3 アタック・ブロック時ターン1回オープン） ===")
{
    const s = game("sx02-e1")
    s.turnPlayer = "p2"
    placeBurst(s, "p1", SX02)
    const opps = [put(s, "p2", VANILLA, 1), put(s, "p2", NINPU, 1), put(s, "p2", ACCEL, 1), put(s, "p2", PURPLE1, 1)]
    const attacker = opps[0]!
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(opps.every((x) => !s.players.p2.field.spirits.includes(x)), "SD40-X02-e1: BP12000以下の相手スピリット4体を破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SX02), "SD40-X02-e1: このカードをコストを支払わずに召喚")

    const s2 = game("sx02-e2")
    const atk = put(s2, "p1", SX02, coresForLv(SX02, 2))
    s2.players.p1.deck = [NINPU, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "SD40-X02アタック")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === NINPU), "SD40-X02-e2: オープンした忍風をコストを支払わずに召喚")
    assert(s2.players.p1.hand.includes(VANILLA), "SD40-X02-e2: 残ったカードは手札に加える")
    // 同じターンに回復して再アタックしても、ターンに1回なのでオープンしない
    atk.isRested = false
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    const deckBefore = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "SD40-X02再アタック")
    assert(s2.players.p1.deck.length === deckBefore, "SD40-X02-e2: ターンに1回なので2回目はオープンしない")

    const s3 = game("sx02-e3")
    s3.turnPlayer = "p2"
    const blocker = put(s3, "p1", SX02, coresForLv(SX02, 2))
    s3.players.p1.deck = [NINPU, VANILLA, VANILLA]
    const attacker3 = put(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "相手アタック")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "SD40-X02でブロック")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === NINPU), "SD40-X02-e3: ブロック時にもオープンして忍風を召喚")
    const s4 = game("sx02-e2-lv1")
    const atk4 = put(s4, "p1", SX02, coresForLv(SX02, 1))
    s4.players.p1.deck = [NINPU, VANILLA]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "SD40-X02 Lv1アタック")
    assert(s4.players.p1.deck.length === 2, "SD40-X02-e2: Lv1ではオープンしない")
}

console.log("=== 8. SD41-001（e1 不死：0/3） ===")
{
    const s = game("t001")
    s.turnPlayer = "p2"
    s.players.p1.trashCards = [T001]
    const mine = put(s, "p1", VANILLA, 1) // コスト1
    const cost3 = put(s, "p1", S006, coresForLv(S006, 1)) // コスト3
    const attacker = put(s, "p2", SYMBOL2, coresForLv(SYMBOL2, 2))
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "block", instanceId: cost3.instanceId }) === null, "コスト3でブロック")
    for (let i = 0; i < 8 && s.battle; i++) {
        const pid = s.priorityPlayer
        if (!pid) break
        handleAction(s, pid, { type: "pass" })
    }
    assert(!s.players.p1.field.spirits.includes(cost3), "コスト3の自分のスピリットが破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === T001), "SD41-001-e1: トラッシュから召喚できる（非対話は召喚する）")
    assert(s.players.p1.field.spirits.includes(mine), "ほかのスピリットは残る")
}

console.log("=== 9. SD41-003（e1 アクセルでトラッシュのコスト1以下紫を無償召喚→手元） ===")
{
    const s = game("t003")
    s.players.p1.trashCards = [PURPLE1, VANILLA]
    s.players.p1.hand = [T003]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD41-003-e1" }) === null, "SD41-003-e1: アクセルを使用")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PURPLE1), "SD41-003-e1: トラッシュのコスト1以下の紫スピリットを無償召喚")
    assert(s.players.p1.tegamoto.includes(T003), "SD41-003-e1: オープンして手元に置く")
}

console.log("=== 10. SD41-004（e1 Lv2アタック時 相手がコアをリザーブへ置くことでドロー） ===")
{
    const s = game("t004")
    const atk = put(s, "p1", T004, coresForLv(T004, 2))
    const opp = put(s, "p2", VANILLA, 2)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "SD41-004アタック")
    assert(opp.cores === 1 && s.players.p2.reserve === reserveBefore + 1, "SD41-004-e1: 相手のスピリットのコア1個を相手のリザーブに置く")
    assert(s.players.p1.hand.length === 1, "SD41-004-e1: デッキから1枚ドロー")
    const s2 = game("t004-lv1")
    const atk2 = put(s2, "p1", T004, coresForLv(T004, 1))
    const opp2 = put(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "SD41-004 Lv1アタック")
    assert(opp2.cores === 2 && s2.players.p1.hand.length === 0, "SD41-004-e1: Lv1では発揮しない")
}

console.log("=== 11. SD41-005（e1 アクセルでコア除去＋1コストで2個除去→手元 / e2 召喚時ドロー） ===")
{
    const s = game("t005-e1")
    const opp = put(s, "p2", VANILLA, 4)
    s.players.p1.hand = [T005]
    openOwnFlash(s)
    const reserveBefore = s.players.p1.reserve
    const oppReserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD41-005-e1" }) === null, "SD41-005-e1: アクセルを使用")
    assert(opp.cores === 1, "SD41-005-e1: コア1個＋さらに2個を相手のリザーブに置く")
    assert(s.players.p2.reserve === oppReserveBefore + 3, "SD41-005-e1: 相手のリザーブに3個")
    assert(s.players.p1.reserve === reserveBefore - 5, "SD41-005-e1: アクセル4コスト＋1コストを支払う（紫シンボルが無いので軽減なし）")
    assert(s.players.p1.tegamoto.includes(T005), "SD41-005-e1: オープンして手元に置く")
    const s2 = game("t005-e2", "main")
    s2.players.p1.hand = [T005]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "SD41-005を召喚")
    assert(s2.players.p1.hand.length === 1, "SD41-005-e2: 召喚時に1枚ドロー")
}

console.log("=== 12. SD41-006（e1 召喚時ライフのコアをトラッシュへ置くことで2枚ドロー / e2 Lv2アタック時コア除去） ===")
{
    const s = game("t006-e1", "main")
    placeBurst(s, "p1", VANILLA)
    s.players.p1.hand = [T006]
    const lifeBefore = s.players.p1.life
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD41-006を召喚")
    assert(s.players.p1.life === lifeBefore - 1, "SD41-006-e1: 自分のライフのコア1個をトラッシュに置く")
    assert(s.players.p1.hand.length === 2, "SD41-006-e1: デッキから2枚ドロー")
    assert(s.players.p1.burstSet, "SD41-006-e1: この効果で自分のバーストは発動できない")
    const s2 = game("t006-e2")
    const atk = put(s2, "p1", T006, coresForLv(T006, 2))
    const oppNex = put(s2, "p2", NEXUS3, 2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "SD41-006アタック")
    assert(oppNex.cores === 1, "SD41-006-e2: 相手のネクサスのコア1個をリザーブに置く")
    const s3 = game("t006-e2-lv1")
    const atk3 = put(s3, "p1", T006, coresForLv(T006, 1))
    const opp3 = put(s3, "p2", VANILLA, 2)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "SD41-006 Lv1アタック")
    assert(opp3.cores === 2, "SD41-006-e2: Lv1では発揮しない")
}

console.log("=== 13. SD41-X02（e1 消滅/破壊後バーストで全員コア2個ずつ＋消滅分ボイドから / e2 Lv2アタック時トラッシュ10枚につき紫シンボル） ===")
{
    const s = game("tx02-e1", "main")
    placeBurst(s, "p1", TX02)
    const mine = put(s, "p1", VANILLA, 1) // コア1個→消滅する
    const makai = put(s, "p1", T004, coresForLv(T004, 2)) // 魔界兵（名前を含む）
    const opp = put(s, "p2", NINPU, 3)
    const reserveBefore = s.players.p1.reserve
    s.turnPlayer = "p2"
    s.players.p2.hand = [T_DESTROY]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が破壊効果")
    assert(!s.players.p1.field.spirits.includes(mine), "自分のスピリットが破壊された")
    assert(makai.cores === coresForLv(T004, 2), "SD41-X02-e1: カード名に「魔界」を含むスピリットのコアは置かない")
    assert(opp.cores === 1, "SD41-X02-e1: 相手のスピリットすべてのコア2個ずつを持ち主のリザーブに置く")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === TX02), "SD41-X02-e1: このカードをコストを支払わずに召喚")
    assert(s.players.p1.reserve >= reserveBefore, "SD41-X02-e1: リザーブは減らない（消滅分は相手ターンなのでボイドからは置かない）")

    const s2 = game("tx02-e1-ownturn")
    placeBurst(s2, "p1", TX02)
    const attacker2 = put(s2, "p1", VANILLA, 2)
    const ally2 = put(s2, "p1", NINPU, 1) // コア1個→この効果で消滅する
    const opp2 = put(s2, "p2", ACCEL, 3)
    const reserve2 = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "自分のターンにアタック")
    s2.players.p2.hand = [T_DESTROY]
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフラッシュで破壊効果")
    assert(!s2.players.p1.field.spirits.includes(ally2), "SD41-X02-e1: コア2個ずつ置いて消滅した")
    assert(opp2.cores === 1, "SD41-X02-e1: 相手もコア2個置く")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === TX02), "SD41-X02-e1: 召喚した")
    assert(s2.players.p1.reserve === reserve2 + 3, "SD41-X02-e1: 自分のターンで消滅1体につきボイドからコア1個をリザーブへ（破壊分2個＋消滅分1個の戻り＋ボイド1個−召喚で置く1個）")

    const s3 = game("tx02-e2")
    const atk = put(s3, "p1", TX02, coresForLv(TX02, 2))
    s3.players.p1.trashCards = Array.from({ length: 20 }, () => VANILLA)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "SD41-X02アタック")
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["purple"]) === 3, "SD41-X02-e2: トラッシュ20枚で紫シンボル2つ追加（本来1つ＋2つ）")
    const s4 = game("tx02-e2-main", "main")
    put(s4, "p1", TX02, coresForLv(TX02, 2))
    s4.players.p1.trashCards = Array.from({ length: 20 }, () => VANILLA)
    refreshLevelAsOverrides(s4)
    assert(countSymbols(s4.players.p1, ["purple"]) === 1, "SD41-X02-e2: アタックしていない間は追加されない")
    const s5 = game("tx02-e2-lv1")
    const atk5 = put(s5, "p1", TX02, coresForLv(TX02, 1))
    s5.players.p1.trashCards = Array.from({ length: 20 }, () => VANILLA)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "SD41-X02 Lv1アタック")
    refreshLevelAsOverrides(s5)
    assert(countSymbols(s5.players.p1, ["purple"]) === 1, "SD41-X02-e2: Lv1では追加されない")
}

console.log("すべてのチェックに合格しました 🎉（part1914）")
