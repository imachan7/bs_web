// smoke パート1913（BS42 u05：煌臨編 段3 青12枚・BS42-062, 063, 064, 066, 067, 068, 070, 094, CP03, RV011, RV012, 089。#1982）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS42_PLAN_blue.md
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"

const C062 = "BS42-062" // 三つ首海賊団ロッド・ワイラー（青・コスト2・異合/剣獣）
const C063 = "BS42-063" // 龍皇海賊団 航海士のラブ（青・コスト3・異合）
const C064 = "BS42-064" // 勇輝ヒーロー ブルーブレイズ（青・コスト4・輝属/闘神）
const C066 = "BS42-066" // 三つ首海賊団イングレイ（青・コスト5・異合/剣獣）
const C067 = "BS42-067" // 勇輝ヒーロー ライトニング（青・コスト6・輝属/闘神）
const C068 = "BS42-068" // 三つ首海賊団ピットブル（青・コスト6・異合/剣獣）
const C070 = "BS42-070" // 海賊連合 副総長ロングノーズ（青・コスト8・異合）
const C094 = "BS42-094" // クイックドロウ（青マジック・コスト3）
const CP03 = "BS42-CP03" // 輝石十二晶 十二月終神クロノデック（青・コスト6・誕晶神/神皇）
const RV011 = "BS42-RV011" // 海賊ラッコルセア（青・コスト2・獣頭）
const RV012 = "BS42-RV012" // 炎蜥蜴クトゥグマ（青・コスト3・異合）
const C089 = "BS42-089" // 襲撃！ 海賊船グリードッグ号（青/緑ネクサス・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（ブレイヴ・コスト5・合体条件コスト3以上）
const NEXUS3 = "BS29-071" // 剣帝眠る霊廟（青ネクサス・コスト3）
const SHINJU = "BS42-072" // 甲殻銃クワガシマ（緑ブレイヴ・コスト4・神銃）
const NON_IKAI_KOURIN = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・十冠/皇獣・煌臨：コスト4以上）
const BIG = "BS41-058" // 煌天使スィーリエル（黄・コスト8・天霊）

const T_REMOVE = "TEST-BS42U05-REMOVE"
const T_DESTROY = "TEST-BS42U05-DESTROY"
const T_SUMMON_DRAW = "TEST-BS42U05-SUMMON-DRAW"
const T_UNBLOCK = "TEST-BS42U05-UNBLOCK"
const T_DESTROY_OWN = "TEST-BS42U05-DESTROY-OWN"
CARD_DB.set(T_REMOVE, {
    ...getCard("BS01-115"), cardId: T_REMOVE, name: "コア除去テスト", cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-BS42U05-RM-e1", kind: "magic", timing: "flash", action: { type: "removeCores", from: ["spirit"], to: "reserve", target: "spread", count: 1 } }],
} as never)
CARD_DB.set(T_DESTROY, {
    ...getCard("BS01-115"), cardId: T_DESTROY, name: "破壊テスト", cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-BS42U05-DE-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
} as never)
CARD_DB.set(T_DESTROY_OWN, {
    ...getCard("BS01-115"), cardId: T_DESTROY_OWN, name: "自分の破壊テスト", cost: 0, reduction: [], flash: true,
    effects: [{ id: "TEST-BS42U05-DO-e1", kind: "magic", timing: "flash", action: { type: "destroy", side: "own", count: 1 } }],
} as never)
CARD_DB.set(T_SUMMON_DRAW, {
    ...getCard(VANILLA), cardId: T_SUMMON_DRAW, name: "召喚時ドローテスト",
    effects: [{ id: "TEST-BS42U05-SD-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(T_UNBLOCK, {
    ...getCard(VANILLA), cardId: T_UNBLOCK, name: "ブロックされないテスト",
    effects: [{ id: "TEST-BS42U05-UB-e1", kind: "constraint", levels: [1, 2], constraint: { type: "unblockableBy" } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C062).name === "三つ首海賊団ロッド・ワイラー" && getCard(C062).cost === 2, "062")
    assert(getCard(C063).name === "龍皇海賊団 航海士のラブ" && getCard(C063).family.includes("異合"), "063")
    assert(getCard(C064).name === "勇輝ヒーロー ブルーブレイズ" && getCard(C064).family.includes("闘神"), "064")
    assert(getCard(C066).name === "三つ首海賊団イングレイ" && getCard(C066).cost === 5, "066")
    assert(getCard(C067).name === "勇輝ヒーロー ライトニング" && getCard(C067).cost === 6, "067")
    assert(getCard(C068).name === "三つ首海賊団ピットブル" && getCard(C068).cost === 6, "068")
    assert(getCard(C070).name === "海賊連合 副総長ロングノーズ" && getCard(C070).cost === 8, "070")
    assert(getCard(C094).name === "クイックドロウ" && getCard(C094).type === "magic", "094")
    assert(getCard(CP03).name === "輝石十二晶 十二月終神クロノデック" && getCard(CP03).family.includes("誕晶神"), "CP03")
    assert(getCard(RV011).name === "海賊ラッコルセア" && getCard(RV011).cost === 2, "RV011")
    assert(getCard(RV012).name === "炎蜥蜴クトゥグマ" && getCard(RV012).cost === 3, "RV012")
    assert(getCard(C089).name === "襲撃！ 海賊船グリードッグ号" && getCard(C089).type === "nexus", "089")
    assert(getCard(VANILLA).effects.length === 0 && getCard(SHINJU).family.includes("神銃"), "補助カード")
    assert(getCard(NON_IKAI_KOURIN).family.includes("十冠") && !getCard(NON_IKAI_KOURIN).family.includes("異合"), "非異合の煌臨カード")
    const counts: Record<string, number> = {
        [C062]: 2, [C063]: 1, [C064]: 2, [C066]: 2, [C067]: 2, [C068]: 2,
        [C070]: 4, [C094]: 1, [CP03]: 4, [RV011]: 1, [RV012]: 3, [C089]: 2,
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
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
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

function combineDirect(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string): void {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

function passBattleToLife(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 1. BS42-062（e1 相手にコアを取られない / e2 自分のメインで緑シンボル追加） ===")
{
    const s = game("062-e2", "main")
    put(s, "p1", C062, coresForLv(C062, 1))
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["green"]) === 1, "062-e2: 自分のメインステップで緑シンボル1つ追加")
    const sAtk = game("062-e2-attack")
    put(sAtk, "p1", C062, coresForLv(C062, 1))
    refreshLevelAsOverrides(sAtk)
    assert(countSymbols(sAtk.players.p1, ["green"]) === 0, "062-e2: アタックステップでは追加されない")

    const s2 = game("062-e1", "main")
    const sp = put(s2, "p1", C062, coresForLv(C062, 2))
    s2.turnPlayer = "p2"
    s2.players.p2.hand = [T_REMOVE]
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がコア除去")
    assert(sp.cores === coresForLv(C062, 2), "062-e1: 相手によってコアを取り除かれない")
    const s3 = game("062-e1-vanilla", "main")
    const van = put(s3, "p1", VANILLA, 2)
    s3.turnPlayer = "p2"
    s3.players.p2.hand = [T_REMOVE]
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がコア除去2")
    assert(van.cores === 1, "062-e1: 守られていないスピリットはコアを取られる")
}

console.log("=== 2. BS42-063（e1 召喚時にコスト4以下のネクサスを無償配置） ===")
{
    const s = game("063", "main")
    s.players.p1.hand = [C063, NEXUS3, C089]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "063を召喚")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === NEXUS3), "063-e1: コスト3のネクサスを配置")
    assert(s.players.p1.hand.includes(C089), "063-e1: コスト5のネクサスは配置しない")
    const s2 = game("063-none", "main")
    s2.players.p1.hand = [C063, C089]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "063を召喚2")
    assert(s2.players.p1.field.nexuses.length === 0, "063-e1: コスト4以下が無ければ配置しない")
}

console.log("=== 3. BS42-064（e1 召喚時効果は発揮されない / e2 Lv2アタックステップで闘神/誕晶神のコア保護） ===")
{
    const s = game("064-e1-opp", "main")
    put(s, "p1", C064, coresForLv(C064, 1))
    s.turnPlayer = "p2"
    s.players.p2.hand = [T_SUMMON_DRAW]
    const before = s.players.p2.hand.length
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手が召喚時ドローを召喚")
    assert(s.players.p2.hand.length === before - 1, "064-e1: 相手の『召喚時』効果は発揮されない")
    const sOwn = game("064-e1-own", "main")
    put(sOwn, "p1", C064, coresForLv(C064, 1))
    sOwn.players.p1.hand = [T_SUMMON_DRAW]
    assert(act(sOwn, "p1", { type: "summon", handIndex: 0 }) === null, "自分が召喚時ドローを召喚")
    assert(sOwn.players.p1.hand.length === 0, "064-e1: 自分の『召喚時』効果も発揮されない")
    const sNone = game("064-e1-none", "main")
    sNone.players.p1.hand = [T_SUMMON_DRAW]
    assert(act(sNone, "p1", { type: "summon", handIndex: 0 }) === null, "064なしで召喚")
    assert(sNone.players.p1.hand.length === 1, "064-e1: 064がいなければ召喚時ドローする")

    const s2 = game("064-e2")
    const src = put(s2, "p1", C064, coresForLv(C064, 2))
    const ally = put(s2, "p1", C067, coresForLv(C067, 1))
    const total = src.cores + ally.cores
    assert(handleAction(s2, "p1", { type: "attack", instanceId: src.instanceId }) === null, "064アタック")
    s2.players.p2.hand = [T_REMOVE]
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がコア除去")
    assert(src.cores + ally.cores === total, "064-e2: Lv2アタックステップでは闘神のコアを相手に取られない")
    const s3 = game("064-e2-lv1")
    const src3 = put(s3, "p1", C064, coresForLv(C064, 1))
    const ally3 = put(s3, "p1", C067, coresForLv(C067, 1))
    const total3 = src3.cores + ally3.cores
    assert(handleAction(s3, "p1", { type: "attack", instanceId: src3.instanceId }) === null, "064 Lv1アタック")
    s3.players.p2.hand = [T_REMOVE]
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がコア除去2")
    assert(src3.cores + ally3.cores === total3 - 1, "064-e2: Lv1ではコアを取られる")
    const s4 = game("064-e2-main", "main")
    const src4 = put(s4, "p1", C064, coresForLv(C064, 2))
    const ally4 = put(s4, "p1", C067, coresForLv(C067, 1))
    const total4 = src4.cores + ally4.cores
    s4.turnPlayer = "p2"
    s4.players.p2.hand = [T_REMOVE]
    assert(act(s4, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がコア除去3")
    assert(src4.cores + ally4.cores === total4 - 1, "064-e2: メインステップでは守られない")
}

console.log("=== 4. BS42-066（e1 異合を重ねるとき回復 / e2 Lv2アタック時 最低コスト破壊＋連鎖緑で疲労） ===")
{
    const s = game("066-e1")
    const host = put(s, "p1", C066, coresForLv(C066, 1))
    host.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C070]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "異合の070を066に煌臨")
    assert(host.cardId === C070 && !host.isRested, "066-e1: 異合を重ねたスピリットを回復させる")
    assert(!s.players.p2.field.spirits.includes(opp), "070-e2: 煌臨時にコスト8以下の相手スピリットを破壊")
    const s2 = game("066-e1-nonikai")
    const host2 = put(s2, "p1", C066, coresForLv(C066, 1))
    host2.isRested = true
    s2.players.p1.hand = [NON_IKAI_KOURIN]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "非異合を066に煌臨")
    assert(host2.cardId === NON_IKAI_KOURIN && host2.isRested, "066-e1: 異合でなければ回復しない")

    const s3 = game("066-e2")
    const atk = put(s3, "p1", C066, coresForLv(C066, 2))
    const cheap = put(s3, "p2", VANILLA, 1) // コスト1
    const pricey = put(s3, "p2", BIG, coresForLv(BIG, 1)) // コスト8
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "066アタック")
    assert(!s3.players.p2.field.spirits.includes(cheap) && s3.players.p2.field.spirits.includes(pricey), "066-e2: 最もコストの低い相手スピリット1体を破壊")
    const s4 = game("066-e2-rensa")
    const atk4 = put(s4, "p1", C066, coresForLv(C066, 2))
    put(s4, "p1", SHINJU, 1) // 緑シンボル
    const cheap4 = put(s4, "p2", VANILLA, 1)
    const other4 = put(s4, "p2", BIG, coresForLv(BIG, 1))
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "066アタック（緑シンボルあり）")
    assert(!s4.players.p2.field.spirits.includes(cheap4), "066-e2: 最低コストを破壊")
    assert(other4.isRested, "066-e2: 連鎖（緑シンボル）で相手スピリット1体を疲労させる")
    const s5 = game("066-e2-lv1")
    const atk5 = put(s5, "p1", C066, coresForLv(C066, 1))
    const opp5 = put(s5, "p2", VANILLA, 1)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "066 Lv1アタック")
    assert(s5.players.p2.field.spirits.includes(opp5), "066-e2: Lv1では破壊しない")
}

console.log("=== 5. BS42-067（e1 召喚時発揮後バースト＋手札5枚以上を3枚に / e2 Lv2アタック時 誕晶神がいれば5枚破棄） ===")
{
    const s = game("067-e1", "main")
    placeBurst(s, "p1", C067)
    s.turnPlayer = "p2"
    s.players.p2.hand = [T_SUMMON_DRAW, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手が召喚時効果を発揮")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C067), "067-e1: バーストでコストを支払わずに召喚")
    assert(s.players.p2.hand.length === 3, "067-e1: 相手の手札を3枚になるように破棄")
    const s2 = game("067-e1-small", "main")
    placeBurst(s2, "p1", C067)
    s2.turnPlayer = "p2"
    s2.players.p2.hand = [T_SUMMON_DRAW, VANILLA, VANILLA]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手が召喚時効果を発揮2")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C067), "067-e1: 手札が少なくても召喚はする")
    assert(s2.players.p2.hand.length === 3, "067-e1: 相手の手札が5枚未満なら破棄しない")

    const s3 = game("067-e2")
    const atk = put(s3, "p1", C067, coresForLv(C067, 2))
    put(s3, "p1", CP03, coresForLv(CP03, 1)) // 誕晶神
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "067アタック")
    assert(s3.players.p2.trashCards.length === 5, "067-e2: 誕晶神がいるとき相手デッキを5枚破棄")
    const s4 = game("067-e2-none")
    const atk4 = put(s4, "p1", C067, coresForLv(C067, 2))
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "067アタック（誕晶神なし）")
    assert(s4.players.p2.trashCards.length === 0, "067-e2: 誕晶神がいなければ破棄しない")
}

console.log("=== 6. BS42-068（e1 アタック時 ブレイヴコスト無視でコスト5以下破壊＋連鎖緑 / e2 合体時Lv2 ライフ減少でライフのコアをリザーブへ） ===")
{
    const s = game("068-e1")
    const atk = put(s, "p1", C068, coresForLv(C068, 1))
    put(s, "p1", SHINJU, 1) // 緑シンボル
    const combined = put(s, "p2", C066, coresForLv(C066, 1)) // コスト5
    const other = put(s, "p2", BIG, coresForLv(BIG, 1))
    combineDirect(s, "p2", combined, BRAVE) // コスト5のブレイヴと合体すると合計コスト10
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "068アタック")
    assert(!s.players.p2.field.spirits.includes(combined), "068-e1: ブレイヴのコストを無視してコスト5以下の相手スピリットを破壊")
    assert(other.isRested, "068-e1: 連鎖（緑シンボル）で相手スピリット1体を疲労させる")

    const s2 = game("068-e2", "main")
    const host = put(s2, "p1", C068, coresForLv(C068, 2))
    const brave2 = put(s2, "p1", BRAVE, 1)
    assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: brave2.instanceId, hostInstanceId: host.instanceId }) === null, "068を合体させる")
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const lifeBefore = s2.players.p2.life
    const reserveBefore = s2.players.p2.reserve
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体068アタック")
    passBattleToLife(s2)
    assert(s2.players.p2.life === lifeBefore - 2, "068-e2: ライフを減らした分に加えてもう1個ライフのコアがリザーブへ")
    assert(s2.players.p2.reserve === reserveBefore + 2, "068-e2: 相手のリザーブに2個置かれる")
    const s3 = game("068-e2-nocombine")
    const atk3 = put(s3, "p1", C068, coresForLv(C068, 2))
    const life3 = s3.players.p2.life
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "068単体アタック")
    passBattleToLife(s3)
    assert(s3.players.p2.life === life3 - 1, "068-e2: 合体していなければ追加で減らない")
}

console.log("=== 7. BS42-070（e1 煌臨：青＆コスト5以上 / e3 アタック時破壊 / e4 煌臨中Lv2 ネクサス2つ疲労で海賊を回復） ===")
{
    const s = game("070-e1")
    const cheapBlue = put(s, "p1", C062, coresForLv(C062, 1)) // 青・コスト2
    const host = put(s, "p1", C066, coresForLv(C066, 1)) // 青・コスト5
    s.players.p1.hand = [C070]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cheapBlue.instanceId }) !== null, "070-e1: コスト5未満には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "070-e1: 青コスト5以上に煌臨")
    assert(host.cardId === C070, "重なった")

    const s2 = game("070-e3")
    const atk = put(s2, "p1", C070, coresForLv(C070, 1))
    const opp = put(s2, "p2", VANILLA, 1)
    const combined = put(s2, "p2", C066, coresForLv(C066, 1))
    combineDirect(s2, "p2", combined, BRAVE)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "070アタック")
    assert(!s2.players.p2.field.spirits.includes(opp), "070-e3: コスト8以下の合体していない相手スピリットを破壊")
    assert(s2.players.p2.field.spirits.includes(combined), "070-e3: 合体しているスピリットは破壊しない")

    const s3 = game("070-e4")
    const sp = put(s3, "p1", C070, coresForLv(C070, 2), [C066])
    const pirate = put(s3, "p1", C062, coresForLv(C062, 1)) // 三つ首海賊団
    pirate.isRested = true
    const nex1 = put(s3, "p1", NEXUS3, 0)
    const nex2 = put(s3, "p1", C089, 0)
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "BS42-070-e4" }) === null, "070-e4を起動")
    assert(nex1.isRested && nex2.isRested, "070-e4: 自分のネクサス2つを疲労させる")
    assert(!pirate.isRested, "070-e4: カード名に「海賊」を含む自分のスピリットを回復させる")
    const s4 = game("070-e4-no-origin")
    const sp4 = put(s4, "p1", C070, coresForLv(C070, 2))
    put(s4, "p1", NEXUS3, 0)
    put(s4, "p1", C089, 0)
    openOwnFlash(s4)
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: sp4.instanceId, effectId: "BS42-070-e4" }) !== null, "070-e4: 煌臨中でなければ起動できない")
}

console.log("=== 8. BS42-094（e1 神銃ブレイヴ無償召喚→そのコスト以下の相手スピリット破壊） ===")
{
    const s = game("094")
    s.players.p1.hand = [C094, SHINJU]
    const opp4 = put(s, "p2", C064, coresForLv(C064, 1)) // コスト4
    const opp8 = put(s, "p2", BIG, coresForLv(BIG, 1)) // コスト8
    openOwnFlash(s)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "094を使用")
    const braveOut = s.players.p1.field.spirits.some((x) => x.cardId === SHINJU)
        || s.players.p1.field.combinedBraves.some((x) => x.cardId === SHINJU)
    assert(braveOut, "094-e1: 神銃ブレイヴをコストを支払わずに召喚")
    assert(!s.players.p2.field.spirits.includes(opp4), "094-e1: そのブレイヴのコスト（4）以下の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.includes(opp8), "094-e1: コスト8は破壊しない")

    const s2 = game("094-no-brave")
    s2.players.p1.hand = [C094]
    const low = put(s2, "p2", VANILLA, 1) // コスト1
    openOwnFlash(s2)
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p2.field.spirits.includes(low), "094-e1: ブレイヴを召喚していなければ破壊しない")
}

console.log("=== 9. BS42-CP03（e1 煌封印 / e2 破壊されず条件無視 / e4 輝石奥義・地） ===")
{
    const s = game("cp03-e1-e2", "attack", true)
    const host = put(s, "p1", CP03, coresForLv(CP03, 1))
    s.players.p1.hand = [C070]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "CP03-e3: 条件を無視して煌臨できる（070は青コスト5以上が対象だがCP03はコスト6青）")
    assert(s.pendingChoice?.options?.includes("ライフに置く") === true, "CP03-e1: 【煌封印】でソウルコアの置き先を聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    assert(host.cardId === C070, "重なった")
    assert(s.players.p1.soulCore?.zone === "life" && s.players.p1.life === 6, "CP03-e1: ソウルコアをライフに置いてライフ+1")

    const s2 = game("cp03-e2-destroy", "main")
    const sp = put(s2, "p1", CP03, coresForLv(CP03, 1))
    s2.turnPlayer = "p2"
    s2.players.p2.hand = [T_DESTROY]
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊効果")
    assert(s2.players.p1.field.spirits.includes(sp), "CP03-e2: 効果で破壊されない")
    const s2b = game("cp03-e2-own", "main")
    const spb = put(s2b, "p1", CP03, coresForLv(CP03, 1))
    s2b.players.p1.hand = [T_DESTROY_OWN]
    assert(act(s2b, "p1", { type: "castMagic", handIndex: 0 }) === null, "自分が破壊効果")
    assert(s2b.players.p1.field.spirits.includes(spb), "CP03-e2: 自分の効果でも破壊されない")

    const s3 = game("cp03-e4", "attack", true)
    const atk = put(s3, "p1", CP03, coresForLv(CP03, 1))
    const ally = put(s3, "p1", C066, coresForLv(C066, 1))
    ally.isRested = true
    const nex = put(s3, "p1", NEXUS3, 0)
    s3.players.p1.trashCards = [C062, C063, C064] // 青シンボル3つ
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "CP03アタック")
    assert(s3.pendingChoice?.options?.includes("発動する") === true, "CP03-e4: 発動確認が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: ally.instanceId }) === null, "回復させるスピリットを選ぶ")
    assert(nex.isRested, "CP03-e4: 自分のネクサス1つを疲労させる")
    assert(!ally.isRested, "CP03-e4: 自分のスピリット1体を回復する")
    assert(currentLevel(ally).level === 3, "CP03-e4: このターンの間、そのスピリットを最高Lvとして扱う")
    const s4 = game("cp03-e4-trash")
    const atk4 = put(s4, "p1", CP03, coresForLv(CP03, 1))
    const ally4 = put(s4, "p1", C066, coresForLv(C066, 1))
    ally4.isRested = true
    put(s4, "p1", NEXUS3, 0)
    s4.players.p1.trashCards = [C062, C063, VANILLA] // 赤シンボルが混ざる
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "CP03アタック2")
    assert(ally4.isRested, "CP03-e4: トラッシュが青シンボルのみでなければ発揮しない")
}

console.log("=== 10. BS42-RV011（e1 ネクサス配置でコア1個、ターンに1回） ===")
{
    const s = game("rv011", "main")
    const sp = put(s, "p1", RV011, coresForLv(RV011, 1))
    s.players.p1.hand = [NEXUS3, C089]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ネクサスを配置")
    assert(sp.cores === coresForLv(RV011, 1) + 1, "RV011-e1: ボイドからコア1個を置く")
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "2つ目のネクサスを配置")
    assert(sp.cores === coresForLv(RV011, 1) + 1, "RV011-e1: この効果はターンに1回しか使えない")
}

console.log("=== 11. BS42-RV012（e1 ブロックされない相手のアタック中に無償召喚 / e2 ブロックできる / e3 破壊時に残る） ===")
{
    const s = game("rv012-e1-e2")
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", T_UNBLOCK, 1)
    s.players.p1.hand = [RV012]
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "ブロックされない相手がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュをパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手もパス")
    const blocker = put(s, "p1", RV012, coresForLv(RV012, 1))
    assert(handleAction(s, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "RV012-e2: ブロックされない相手スピリットをブロックできる")

    const s2 = game("rv012-e1")
    s2.turnPlayer = "p2"
    const attacker2 = put(s2, "p2", T_UNBLOCK, 1)
    s2.players.p1.hand = [RV012]
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "ブロックされない相手がアタック2")
    const reserveBefore = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS42-RV012-e1" }, handIndex: 0, cores: 1 }) === null, "RV012-e1: 手札からコストを支払わずに召喚できる")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === RV012), "RV012-e1: 場に出た")
    assert(s2.players.p1.reserve === reserveBefore - 1, "RV012-e1: 置くコア1個だけ払う")
    const s3 = game("rv012-e1-none")
    s3.turnPlayer = "p2"
    const attacker3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [RV012]
    assert(handleAction(s3, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "通常の相手がアタック")
    assert(handleAction(s3, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS42-RV012-e1" }, handIndex: 0, cores: 1 }) !== null, "RV012-e1: ブロックされない相手がアタックしていなければ召喚できない")

    const s4 = game("rv012-e3", "main")
    const sp = put(s4, "p1", RV012, coresForLv(RV012, 2))
    sp.isRested = true
    put(s4, "p2", T_UNBLOCK, 1)
    s4.turnPlayer = "p2"
    s4.players.p2.hand = [T_DESTROY]
    assert(act(s4, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊効果")
    assert(s4.players.p1.field.spirits.includes(sp) && !sp.isRested, "RV012-e3: 回復状態でフィールドに残る")
    const s5 = game("rv012-e3-none", "main")
    const sp5 = put(s5, "p1", RV012, coresForLv(RV012, 2))
    s5.turnPlayer = "p2"
    s5.players.p2.hand = [T_DESTROY]
    assert(act(s5, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊効果2")
    assert(!s5.players.p1.field.spirits.includes(sp5), "RV012-e3: ブロックされない相手スピリットがいなければ残らない")
    const s6 = game("rv012-e3-lv1", "main")
    const sp6 = put(s6, "p1", RV012, coresForLv(RV012, 1))
    put(s6, "p2", T_UNBLOCK, 1)
    s6.turnPlayer = "p2"
    s6.players.p2.hand = [T_DESTROY]
    assert(act(s6, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手が破壊効果3")
    assert(!s6.players.p1.field.spirits.includes(sp6), "RV012-e3: Lv1では残らない")
}

console.log("=== 12. BS42-089（e1 合体していない相手はコアを置かないとアタックできない / e2 Lv2 海賊アタック中バースト不可） ===")
{
    const s = game("089-e1")
    s.turnPlayer = "p2"
    put(s, "p1", C089, coresForLv(C089, 1))
    const attacker = put(s, "p2", VANILLA, 1)
    const reserveBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(s.players.p2.reserve === reserveBefore - 1 && s.players.p2.trashCores === trashBefore + 1, "089-e1: 相手のリザーブのコア1個をトラッシュに置く")
    const s2 = game("089-e1-combined")
    s2.turnPlayer = "p2"
    put(s2, "p1", C089, coresForLv(C089, 1))
    const host = put(s2, "p2", C066, coresForLv(C066, 1))
    combineDirect(s2, "p2", host, BRAVE)
    const reserve2 = s2.players.p2.reserve
    assert(handleAction(s2, "p2", { type: "attack", instanceId: host.instanceId }) === null, "合体した相手アタック")
    assert(s2.players.p2.reserve === reserve2, "089-e1: 合体しているスピリットはコアを置かなくてよい")

    const s3 = game("089-e2")
    put(s3, "p1", C089, coresForLv(C089, 2))
    const pirate = put(s3, "p1", C062, coresForLv(C062, 1))
    placeBurst(s3, "p2", C067)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: pirate.instanceId }) === null, "海賊アタック")
    passBattleToLife(s3)
    assert(s3.players.p2.burstSet, "089-e2: 海賊がアタックしている間、相手はバーストを発動できない")
}

console.log("すべてのチェックに合格しました 🎉（part1913）")
