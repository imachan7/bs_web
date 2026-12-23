// smoke パート1894（BS41 u07：煌臨編 段2 青15枚・BS41-061〜066, 068, 070, 071, 082, 083, 094, CP03, RV011, RV012。#1957）
// BS41-067・BS41-095 は今ある部品で書けないため未収録（理由は PR 本文）。計画は docs/design/BS41_PLAN_blue.md
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { trashFrozen } from "../../shared/rules/constraints"
import { handAccelUseDenial } from "../../shared/rules/accelUse"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"

const C061 = "BS41-061" // 龍皇海賊団 音楽家のオナガ（青・コスト2・竜人）
const C062 = "BS41-062" // 勇輝ヒーロー フリーズ（青・コスト3・輝属）
const C063 = "BS41-063" // 龍皇海賊団 見張りのネコジャジャ（青・コスト3・竜人）
const C064 = "BS41-064" // 龍皇海賊団 鉄拳のシュモクック（青・コスト4・竜人）
const C065 = "BS41-065" // 勇輝重装歩兵（青・コスト4・輝属）
const C066 = "BS41-066" // 海賊船喰いのハイドラ・クラーケン（青・コスト6・海獣/皇獣）
const C068 = "BS41-068" // 龍皇海賊団 狙撃手ブルージョー（青・コスト6・竜人）
const C070 = "BS41-070" // 龍皇海賊団 船長ホワイトジャック（青・コスト7・竜人）
const C071 = "BS41-071" // 鮫龍グレイノーズ（青・コスト8・海獣/古竜）
const C082 = "BS41-082" // 宝の地図（青ネクサス・コスト2）
const C083 = "BS41-083" // 進め！ 海賊船ジークフリード号（青ネクサス・コスト4）
const C094 = "BS41-094" // トレジャードロー（青マジック・コスト3）
const CP03 = "BS41-CP03" // 輝石十二晶 九月聖者ムーン・ジェナーロ（青・コスト6・誕晶神）
const RV011 = "BS41-RV011" // 海賊王レヴィアダン（青・コスト7・海獣/皇獣）
const RV012 = "BS41-RV012" // 神凰兵フェニックス・ゴレム（青・コスト10・機獣/神将）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし・赤シンボル1）
const BLUE1 = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・BP1000・効果なし・青シンボル1）
const PIRATE = "BS11-042" // 海賊ラッコルセア（青・コスト2・名前に「海賊」）
const PIRATE2 = "BS25-045" // 見習い海賊テリー（青・コスト2・名前に「海賊」）
const BLUE_NEXUS = "BS29-071" // 剣帝眠る霊廟（青ネクサス・コスト3）
const BLUE_NEXUS2 = "BS31-096" // 千間観音堂（青ネクサス・コスト4）
const TANSHO = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（赤・コスト6・誕晶神）
const ACCEL = "BS37-015"
const C058 = "BS41-058" // 煌天使スィーリエル（黄・コスト8・天霊。CP03の条件無視確認用） // 美麗鬼アラ（紫・コスト3・フラッシュ【アクセル】）

const TEST_REMOVE_CORES = "TEST-BS41U07-REMOVE-CORES"
const TEST_BOUNCE = "TEST-BS41U07-BOUNCE"
const TEST_DESTROY = "TEST-BS41U07-DESTROY"
const TEST_ON_SUMMON = "TEST-BS41U07-ON-SUMMON"
const TEST_DESTROY_NEXUS = "TEST-BS41U07-DESTROY-NEXUS"
const TEST_REMOVE_CORES_PLAIN = "TEST-BS41U07-REMOVE-CORES-PLAIN"

CARD_DB.set(TEST_REMOVE_CORES, {
    ...getCard("BS01-115"),
    cardId: TEST_REMOVE_CORES,
    name: "相手コア除去テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U07-RC-e1", kind: "magic", timing: "main", action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", target: "one", count: 2, filter: { nameContains: "ラッコルセア" } } }],
} as never)
CARD_DB.set(TEST_BOUNCE, {
    ...getCard("BS01-115"),
    cardId: TEST_BOUNCE,
    name: "相手バウンステスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U07-B-e1", kind: "magic", timing: "main", action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], nameContains: "ラッコルセア" } } }],
} as never)
CARD_DB.set(TEST_DESTROY, {
    ...getCard("BS01-115"),
    cardId: TEST_DESTROY,
    name: "相手スピリット破壊テスト",
    cost: 0,
    reduction: [],
    flash: true,
    effects: [{ id: "TEST-BS41U07-D-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
} as never)
// 召喚時1ドローするテストスピリット（066の召喚時無効確認用。VANILLAの複製に効果を足す）
CARD_DB.set(TEST_ON_SUMMON, {
    ...getCard(VANILLA),
    cardId: TEST_ON_SUMMON,
    name: "召喚時ドローテスト",
    effects: [{ id: "TEST-BS41U07-OS-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "draw", count: 1 } }],
} as never)

CARD_DB.set(TEST_DESTROY_NEXUS, {
    ...getCard("BS01-115"),
    cardId: TEST_DESTROY_NEXUS,
    name: "相手ネクサス破壊テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U07-DN-e1", kind: "magic", timing: "main", action: { type: "destroy", nexus: "only", count: 1 } }],
} as never)

CARD_DB.set(TEST_REMOVE_CORES_PLAIN, {
    ...getCard("BS01-115"),
    cardId: TEST_REMOVE_CORES_PLAIN,
    name: "相手コア除去テスト（無指定）",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U07-RCP-e1", kind: "magic", timing: "main", action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", target: "one", count: 2, filter: { nameContains: "ロクケラトプス" } } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C061).name === "龍皇海賊団 音楽家のオナガ" && getCard(C062).name === "勇輝ヒーロー フリーズ", "061/062")
    assert(getCard(C063).name === "龍皇海賊団 見張りのネコジャジャ" && getCard(C064).name === "龍皇海賊団 鉄拳のシュモクック", "063/064")
    assert(getCard(C065).name === "勇輝重装歩兵" && getCard(C065).family.includes("輝属"), "065")
    assert(getCard(C066).name === "海賊船喰いのハイドラ・クラーケン" && getCard(C068).name === "龍皇海賊団 狙撃手ブルージョー", "066/068")
    assert(getCard(C070).name === "龍皇海賊団 船長ホワイトジャック" && getCard(C071).name === "鮫龍グレイノーズ", "070/071")
    assert(getCard(C082).name === "宝の地図" && getCard(C082).type === "nexus", "082")
    assert(getCard(C083).name === "進め！ 海賊船ジークフリード号" && getCard(C083).type === "nexus", "083")
    assert(getCard(C094).name === "トレジャードロー" && getCard(C094).type === "magic", "094")
    assert(getCard(CP03).name === "輝石十二晶 九月聖者ムーン・ジェナーロ" && getCard(CP03).family.includes("誕晶神"), "CP03")
    assert(getCard(RV011).name === "海賊王レヴィアダン" && getCard(RV012).name === "神凰兵フェニックス・ゴレム", "RV011/RV012")
    assert(getCard(PIRATE).name.includes("海賊") && getCard(PIRATE2).name.includes("海賊"), "海賊名")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.includes("blue"), "BLUE_NEXUS")
    assert(getCard(TANSHO).family.includes("誕晶神"), "TANSHO")
    assert(getCard(ACCEL).effect.includes("【アクセル】"), "ACCEL")
    const counts: Record<string, number> = {
        [C061]: 2, [C062]: 5, [C063]: 2, [C064]: 3, [C065]: 1, [C066]: 5, [C068]: 1, [C070]: 3,
        [C071]: 2, [C082]: 2, [C083]: 2, [C094]: 2, [CP03]: 4, [RV011]: 2, [RV012]: 4,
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

console.log("=== 1. BS41-061 龍皇海賊団 音楽家のオナガ（e1 海賊名コア下限3 / e2 Lv2手札・デッキ戻り耐性） ===")
{
    const s = game("061-e1", "main")
    put(s, "p1", C061, coresForLv(C061, 1))
    const pirate = put(s, "p1", PIRATE, 4)
    s.players.p2.hand = [TEST_REMOVE_CORES]
    s.turnPlayer = "p2"
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がコア2個除去")
    assert(pirate.cores === 3, `061-e1: 海賊名スピリットのコアは3個未満にならない（実際=${pirate.cores}）`)
    // 動かない: 海賊名でないスピリットは下限なし
    const s2 = game("061-e1-nonpirate", "main")
    put(s2, "p1", C061, coresForLv(C061, 1))
    const plain = put(s2, "p1", VANILLA, 4)
    s2.players.p2.hand = [TEST_REMOVE_CORES_PLAIN]
    s2.turnPlayer = "p2"
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がコア2個除去2")
    assert(plain.cores === 2, "061-e1: 非海賊名は下限なしで2個になる")
    // e2: Lv2の間、海賊名すべては相手効果で手札・デッキに戻らない
    const s3 = game("061-e2", "main")
    put(s3, "p1", C061, coresForLv(C061, 2))
    const pirate3 = put(s3, "p1", PIRATE, 1)
    s3.players.p2.hand = [TEST_BOUNCE]
    s3.turnPlayer = "p2"
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手バウンス")
    assert(s3.players.p1.field.spirits.includes(pirate3), "061-e2: 海賊名は手札に戻らない")
    // 動かない: Lv1では戻る
    const s4 = game("061-e2-lv1", "main")
    put(s4, "p1", C061, coresForLv(C061, 1))
    const pirate4 = put(s4, "p1", PIRATE, 1)
    s4.players.p2.hand = [TEST_BOUNCE]
    s4.turnPlayer = "p2"
    assert(act(s4, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手バウンス2")
    assert(!s4.players.p1.field.spirits.includes(pirate4) && s4.players.p1.hand.includes(PIRATE), `061-e2: Lv1では手札に戻る（手札=${s4.players.p1.hand}）`)
}

console.log("=== 2. BS41-062 勇輝ヒーロー フリーズ（e1 トラッシュ凍結 / e2-e4 Lv2アタック・ブロック不可＋完全耐性 / e5 誕晶神で青シンボル追加） ===")
{
    const s = game("062-e1", "main")
    put(s, "p1", C062, coresForLv(C062, 1))
    assert(trashFrozen(s, "p1", VANILLA), "062-e1: 自分のトラッシュのスピリットは凍結")
    assert(trashFrozen(s, "p2", VANILLA), "062-e1: 相手のトラッシュのスピリットも凍結")
    assert(!trashFrozen(s, "p1", C094), "062-e1: マジックカードは凍結しない")
    // e2-e4: Lv2はアタック・ブロックできず、相手の効果を受けない
    const s2 = game("062-lv2")
    const sp2 = put(s2, "p1", C062, coresForLv(C062, 2))
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) !== null, "062-e2: Lv2はアタックできない")
    const res = boardResistanceAgainst(s2, "p1", sp2, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(res !== null, "062-e4: Lv2は相手の効果を受けない")
    const s2b = game("062-lv2-block")
    s2b.turnPlayer = "p2"
    const blocker = put(s2b, "p1", C062, coresForLv(C062, 2))
    const attacker = put(s2b, "p2", VANILLA, 1)
    assert(handleAction(s2b, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s2b, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s2b, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s2b, "p1", { type: "block", instanceId: blocker.instanceId }) !== null, "062-e3: Lv2はブロックできない")
    // 動かない: Lv1はアタックできる
    const s3 = game("062-lv1")
    const sp3 = put(s3, "p1", C062, coresForLv(C062, 1))
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "062: Lv1はアタックできる")
    // e5: Lv2で誕晶神がいる間、青シンボル+1
    const s4 = game("062-e5", "main")
    put(s4, "p1", C062, coresForLv(C062, 2))
    refreshLevelAsOverrides(s4)
    assert(countSymbols(s4.players.p1, ["blue"]) === 1, "062-e5: 誕晶神がいなければ追加なし")
    put(s4, "p1", TANSHO, coresForLv(TANSHO, 1))
    refreshLevelAsOverrides(s4)
    assert(countSymbols(s4.players.p1, ["blue"]) === 2, "062-e5: 誕晶神がいると青シンボル+1")
}

console.log("=== 3. BS41-063 龍皇海賊団 見張りのネコジャジャ（e1 メインでネクサス配置時2ドロー1破棄 / e2 Lv2アタックステップ開始時疲労して相手バースト確認） ===")
{
    const s = game("063-e1", "main")
    put(s, "p1", C063, coresForLv(C063, 1))
    s.players.p1.hand = [BLUE_NEXUS]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ネクサス配置")
    assert(s.players.p1.hand.length === 1, "063-e1: 2枚ドローして1枚破棄（手札1枚）")
    assert(s.players.p1.trashCards.length === 1, "063-e1: 破棄したカードがトラッシュにある")
    // 動かない: 相手のターンに相手がネクサスを配置しても発揮しない
    const s2 = game("063-e1-opp", "main")
    s2.turnPlayer = "p2"
    put(s2, "p1", C063, coresForLv(C063, 1))
    s2.players.p2.hand = [BLUE_NEXUS]
    assert(act(s2, "p2", { type: "setNexus", handIndex: 0 }) === null, "相手ネクサス配置")
    assert(s2.players.p1.hand.length === 0, "063-e1: 相手の配置ではドローしない")
    // e2: Lv2・自分アタックステップ開始時に疲労して相手のバーストを見る（peekOpponentBurst）
    const s3 = game("063-e2", "main")
    const sp3 = put(s3, "p1", C063, coresForLv(C063, 2))
    placeBurst(s3, "p2", RV011)
    s3.phase = "attack"
    // ステップ開始時効果の発火口（フェイズ遷移）を再現する
    fireStepTriggers(s3, "attack")
    assert(sp3.isRested, "063-e2: アタックステップ開始時に疲労した")
    // 動かない: Lv1では疲労しない
    const s4 = game("063-e2-lv1", "main")
    const sp4 = put(s4, "p1", C063, coresForLv(C063, 1))
    s4.phase = "attack"
    fireStepTriggers(s4, "attack")
    assert(!sp4.isRested, "063-e2: Lv1では疲労しない")
    // 「そうしたとき」：相手のバーストが無くても疲労させること自体はできる（ことでではない）
    const s5 = game("063-e2-no-burst", "main")
    const sp5 = put(s5, "p1", C063, coresForLv(C063, 2))
    s5.phase = "attack"
    fireStepTriggers(s5, "attack")
    assert(sp5.isRested, "063-e2: 相手のバーストが無くても疲労する")
}

console.log("=== 4. BS41-064 龍皇海賊団 鉄拳のシュモクック（e1 アタック時ネクサスへコア / e2 Lv2【強襲】） ===")
{
    const s = game("064-e1")
    const sp = put(s, "p1", C064, coresForLv(C064, 1))
    const nexus = put(s, "p1", BLUE_NEXUS, 0)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "064アタック")
    assert(nexus.cores === 1, "064-e1: 自分のネクサスにボイドからコア1個")
    // 動かない: ネクサスが無ければ何も起きない（アタック自体は成立）
    const s2 = game("064-e1-no")
    const sp2 = put(s2, "p1", C064, coresForLv(C064, 2))
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "064アタック（ネクサスなし）")
    assert(s2.players.p1.reserve === 20, "064-e1: ネクサスが無ければコアは動かない")
    // e2: Lv2【強襲：1】はキーワードとして持つ（前提のエントリ数とあわせて確認）
    assert(getCard(C064).effects.some((e) => e.kind === "keyword" && e.keyword === "kyoshu" && e.count === 1), "064-e2: Lv2【強襲：1】")
    // e3: Lv2アタック時に自分のネクサスを疲労させて回復する（ターン1回まで）
    const s3 = game("064-e3")
    const sp3 = put(s3, "p1", C064, coresForLv(C064, 2))
    const nexus3 = put(s3, "p1", BLUE_NEXUS, 0)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "064 Lv2アタック")
    assert(!sp3.isRested, "064-e3: 【強襲】で回復した")
    assert(nexus3.isRested, "064-e3: 自分のネクサスを疲労させた")
}

console.log("=== 5. BS41-065 勇輝重装歩兵（e1 アタック時、誕晶神/輝属の数だけブレイヴ無視コスト3以下破壊） ===")
{
    const s = game("065-e1")
    const sp = put(s, "p1", C065, coresForLv(C065, 1)) // 自身が輝属1体
    const victim = put(s, "p2", VANILLA, 1) // コスト1
    const victim2 = put(s, "p2", BLUE1, 1) // コスト0
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "065アタック")
    const remain = [victim, victim2].filter((x) => s.players.p2.field.spirits.includes(x)).length
    assert(remain === 1, "065-e1: 輝属1体ぶんで1体だけ破壊")
    // 誕晶神を足すと2体破壊できる。コスト4以上は対象外
    const s2 = game("065-e1-two")
    const sp2 = put(s2, "p1", C065, coresForLv(C065, 1))
    put(s2, "p1", TANSHO, coresForLv(TANSHO, 1))
    const v1 = put(s2, "p2", VANILLA, 1)
    const v2 = put(s2, "p2", BLUE1, 1)
    const vBig = put(s2, "p2", C064, coresForLv(C064, 1)) // コスト4
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "065アタック2")
    assert(!s2.players.p2.field.spirits.includes(v1) && !s2.players.p2.field.spirits.includes(v2), "065-e1: 誕晶神＋輝属2体ぶんで2体破壊")
    assert(s2.players.p2.field.spirits.includes(vBig), "065-e1: コスト4は対象外で残る")
}

console.log("=== 6. BS41-066 海賊船喰いのハイドラ・クラーケン（e1 煌臨：青 / e2 青ネクサスへも煌臨 / e3 相手召喚時無効 / e4-e5 Lv2煌臨中アタック不可＋スピリット耐性） ===")
{
    const s = game("066-e1-e2")
    const badHost = put(s, "p1", VANILLA, 1) // 赤
    const host = put(s, "p1", BLUE1, 1) // 青
    s.players.p1.hand = [C066]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "066-e1: 非青には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "066-e1: 青スピリットに煌臨")
    assert(host.cardId === C066, "重なった")
    // e2: コア1個以上の青ネクサスにも煌臨できる。コア0は不可
    const s2 = game("066-e2")
    const nexus0 = put(s2, "p1", BLUE_NEXUS, 0)
    const nexus1 = put(s2, "p1", BLUE_NEXUS2, 1)
    s2.players.p1.hand = [C066]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nexus0.instanceId }) !== null, "066-e2: コア0の青ネクサスには煌臨できない")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nexus1.instanceId }) === null, "066-e2: コア1個以上の青ネクサスに煌臨できる")
    // e3: 相手のスピリット召喚時効果は発揮されない。自分の召喚時は発揮される
    const s3 = game("066-e3", "main")
    put(s3, "p1", C066, coresForLv(C066, 1))
    s3.turnPlayer = "p2"
    s3.players.p2.hand = [TEST_ON_SUMMON]
    assert(act(s3, "p2", { type: "summon", handIndex: 0 }) === null, "相手が召喚時ドロー持ちを召喚")
    assert(s3.players.p2.hand.length === 0, "066-e3: 相手の召喚時効果は発揮されない")
    const s3b = game("066-e3-own", "main")
    put(s3b, "p1", C066, coresForLv(C066, 1))
    s3b.players.p1.hand = [TEST_ON_SUMMON]
    assert(act(s3b, "p1", { type: "summon", handIndex: 0 }) === null, "自分が召喚時ドロー持ちを召喚")
    assert(s3b.players.p1.hand.length === 1, "066-e3: 自分の召喚時効果は発揮される")
    // e4/e5: Lv2で煌臨中の間アタックできず、相手スピリットの効果を受けない
    const s4 = game("066-e4-e5")
    const sp4 = put(s4, "p1", C066, coresForLv(C066, 2), [BLUE1])
    assert(handleAction(s4, "p1", { type: "attack", instanceId: sp4.instanceId }) !== null, "066-e4: Lv2煌臨中はアタックできない")
    const res = boardResistanceAgainst(s4, "p1", sp4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(res !== null, "066-e5: Lv2煌臨中は相手スピリットの効果を受けない")
    const resMagic = boardResistanceAgainst(s4, "p1", sp4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(resMagic === null, "066-e5: 相手マジックの効果は受ける")
    // 動かない: 煌臨中でなければアタックできる
    const s5 = game("066-e4-no")
    const sp5 = put(s5, "p1", C066, coresForLv(C066, 2))
    assert(handleAction(s5, "p1", { type: "attack", instanceId: sp5.instanceId }) === null, "066-e4: 煌臨中でなければアタックできる")
}

console.log("=== 7. BS41-068 龍皇海賊団 狙撃手ブルージョー（e1 アタック時1ドロー→1破棄→そのコスト以下破壊） ===")
{
    const s = game("068-e1")
    const sp = put(s, "p1", C068, coresForLv(C068, 1))
    const victim = put(s, "p2", C064, coresForLv(C064, 1)) // コスト4
    s.players.p1.deck = [C070, VANILLA, VANILLA] // ドローして破棄するカード（コスト7）
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "068アタック")
    assert(s.players.p1.trashCards.includes(C070), "068-e1: 引いたカードを破棄した")
    assert(!s.players.p2.field.spirits.includes(victim), "068-e1: 破棄したカードのコスト以下の相手スピリットを破壊")
    // 破棄したカードのコストが低いと高コストは破壊できない
    const s2 = game("068-e1-low")
    const sp2 = put(s2, "p1", C068, coresForLv(C068, 1))
    const victim2 = put(s2, "p2", C064, coresForLv(C064, 1)) // コスト4
    s2.players.p1.deck = [VANILLA, VANILLA] // コスト1を引いて破棄
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "068アタック2")
    assert(s2.players.p2.field.spirits.includes(victim2), "068-e1: 破棄コスト1ではコスト4を破壊できない")
}

console.log("=== 8. BS41-070 龍皇海賊団 船長ホワイトジャック（e1 召喚時青ネクサス2枚まで配置→枚数ドロー / e2 Lv2【強襲：2】） ===")
{
    const s = game("070-e1", "main")
    s.players.p1.hand = [C070, BLUE_NEXUS]
    s.players.p1.trashCards = [BLUE_NEXUS2]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "070を召喚")
    assert(s.players.p1.field.nexuses.length === 2, "070-e1: 手札とトラッシュから青ネクサス2枚を配置")
    assert(s.players.p1.hand.length === 2, "070-e1: 配置した枚数（2枚）ドロー")
    // 1枚だけなら1ドロー、0枚なら0ドロー
    const s1 = game("070-e1-one", "main")
    s1.players.p1.hand = [C070, BLUE_NEXUS]
    assert(act(s1, "p1", { type: "summon", handIndex: 0 }) === null, "070を召喚（1枚）")
    assert(s1.players.p1.field.nexuses.length === 1 && s1.players.p1.hand.length === 1, "070-e1: 1枚配置で1ドロー")
    const s0 = game("070-e1-zero", "main")
    s0.players.p1.hand = [C070]
    assert(act(s0, "p1", { type: "summon", handIndex: 0 }) === null, "070を召喚（0枚）")
    assert(s0.players.p1.field.nexuses.length === 0 && s0.players.p1.hand.length === 0, "070-e1: 0枚配置でドローなし")
    assert(getCard(C070).effects.some((e) => e.kind === "keyword" && e.keyword === "kyoshu" && e.count === 2), "070-e2: Lv2【強襲：2】")
    // e3: Lv2アタック時に自分のネクサスを疲労させて回復する
    const sK = game("070-e3")
    const spK = put(sK, "p1", C070, coresForLv(C070, 2))
    const nexusK = put(sK, "p1", BLUE_NEXUS, 0)
    assert(handleAction(sK, "p1", { type: "attack", instanceId: spK.instanceId }) === null, "070 Lv2アタック")
    assert(!spK.isRested && nexusK.isRested, "070-e3: 【強襲】で回復しネクサスが疲労した")
}

console.log("=== 9. BS41-071 鮫龍グレイノーズ（e1 煌臨：コスト5以上 / e2 煌臨時ブレイヴ無視コスト8以下破壊＋コア） ===")
{
    const s = game("071-e1-e2")
    const badHost = put(s, "p1", C064, coresForLv(C064, 1)) // コスト4
    const host = put(s, "p1", C066, coresForLv(C066, 1)) // コスト6
    const victim = put(s, "p2", C070, coresForLv(C070, 1)) // コスト7
    const reserveBefore = s.players.p1.reserve
    s.players.p1.hand = [C071]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "071-e1: コスト5未満には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "071-e1: コスト5以上に煌臨")
    assert(host.cardId === C071, "重なった")
    assert(!s.players.p2.field.spirits.includes(victim), "071-e2: コスト8以下を破壊")
    assert(host.cores >= 2 || s.players.p1.reserve < reserveBefore, "071-e2: 自分のスピリットにボイドからコア1個")
    // 破壊できなければコアは置かない
    const s2 = game("071-e2-no")
    const host2 = put(s2, "p1", C066, coresForLv(C066, 1))
    const big = put(s2, "p2", RV012, coresForLv(RV012, 1)) // コスト10
    s2.players.p1.hand = [C071]
    openOwnFlash(s2)
    const coresBefore = host2.cores
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "071煌臨2")
    assert(s2.players.p2.field.spirits.includes(big), "071-e2: コスト9以上は破壊できない")
    assert(host2.cores === coresBefore, "071-e2: 破壊できなければコアを置かない")
}

console.log("=== 10. BS41-082 宝の地図（e1 海賊名アタック時3枚オープン→ネクサス手札＋自身破壊 / e2 Lv2破壊時コア2個） ===")
{
    const s = game("082-e1")
    const nexus = put(s, "p1", C082, coresForLv(C082, 1))
    const pirate = put(s, "p1", PIRATE, 1)
    s.players.p1.deck = [BLUE_NEXUS, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: pirate.instanceId }) === null, "海賊名アタック")
    assert(s.players.p1.hand.includes(BLUE_NEXUS), "082-e1: ネクサスカードを手札に加えた")
    assert(!s.players.p1.field.nexuses.includes(nexus), "082-e1: 手札に加えたので自身を破壊した")
    assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "082-e1: 残りは破棄")
    // ネクサスが無ければ自身は残る
    const s2 = game("082-e1-no")
    const nexus2 = put(s2, "p1", C082, coresForLv(C082, 1))
    const pirate2 = put(s2, "p1", PIRATE, 1)
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: pirate2.instanceId }) === null, "海賊名アタック2")
    assert(s2.players.p1.field.nexuses.includes(nexus2), "082-e1: ネクサスが無ければ自身は残る")
    // 動かない: 海賊名でないスピリットのアタックでは発揮しない
    const s3 = game("082-e1-nonpirate")
    put(s3, "p1", C082, coresForLv(C082, 1))
    const plain = put(s3, "p1", VANILLA, 1)
    s3.players.p1.deck = [BLUE_NEXUS, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非海賊名アタック")
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.deck.length === 4, "082-e1: 非海賊名ではオープンしない")
    // e2: Lv2で破壊されたとき自分のスピリットにコア2個
    const s4 = game("082-e2", "main")
    const nexus4 = put(s4, "p1", C082, coresForLv(C082, 2))
    const ally = put(s4, "p1", VANILLA, 1)
    s4.turnPlayer = "p2"
    s4.players.p2.hand = [TEST_DESTROY_NEXUS]
    assert(act(s4, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がネクサス破壊")
    assert(!s4.players.p1.field.nexuses.includes(nexus4), "082は破壊された")
    assert(ally.cores === 3, `082-e2: 自分のスピリットにボイドからコア2個（実際=${ally.cores}）`)
    // 動かない: Lv1ではコアを置かない
    const s5 = game("082-e2-lv1", "main")
    put(s5, "p1", C082, coresForLv(C082, 1))
    const ally5 = put(s5, "p1", VANILLA, 1)
    s5.turnPlayer = "p2"
    s5.players.p2.hand = [TEST_DESTROY_NEXUS]
    assert(act(s5, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がネクサス破壊2")
    assert(ally5.cores === 1, "082-e2: Lv1ではコアを置かない")
}

console.log("=== 11. BS41-083 進め！ 海賊船ジークフリード号（e1 配置時海賊名コスト6以下召喚 / e2 Lv2海賊名Lv+1） ===")
{
    const s = game("083-e1", "main")
    s.players.p1.hand = [C083, PIRATE]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "083を配置")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PIRATE), "083-e1: 海賊名コスト6以下を無償召喚")
    // 動かない: 海賊名でないカードは召喚しない
    const s2 = game("083-e1-no", "main")
    s2.players.p1.hand = [C083, VANILLA]
    assert(act(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "083を配置2")
    assert(s2.players.p1.field.spirits.length === 0 && s2.players.p1.hand.includes(VANILLA), "083-e1: 非海賊名は召喚しない")
    // e2: Lv2の間、海賊名スピリットすべてはLvが1つ上になる
    const s3 = game("083-e2", "main")
    put(s3, "p1", C083, coresForLv(C083, 2))
    const pirate3 = put(s3, "p1", PIRATE, coresForLv(PIRATE, 1))
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", pirate3) === getCard(PIRATE).levels[1]!.bp, "083-e2: 海賊名はLv2として扱う（BPがLv2の値）")
    const plain3 = put(s3, "p1", VANILLA, coresForLv(VANILLA, 1))
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", plain3) === getCard(VANILLA).levels[0]!.bp, "083-e2: 非海賊名はLvが上がらない")
}

console.log("=== 12. BS41-094 トレジャードロー（e1 メイン3枚オープン→ネクサス配置＋海賊名手札 / e2 フラッシュBP+2000） ===")
{
    const s = game("094-e1", "main")
    s.players.p1.deck = [BLUE_NEXUS, PIRATE, VANILLA, VANILLA]
    s.players.p1.hand = [C094]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "094メイン")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === BLUE_NEXUS), "094-e1: ネクサスカードを配置")
    assert(s.players.p1.hand.includes(PIRATE), "094-e1: 海賊名スピリットを手札に加えた")
    assert(s.players.p1.trashCards.includes(VANILLA), "094-e1: 残りは破棄")
    // e2: フラッシュでスピリット1体BP+2000（自分のスピリット）
    const s2 = game("094-e2")
    const sp2 = put(s2, "p1", C064, coresForLv(C064, 1))
    const before = effectiveBp(s2, "p1", sp2)
    const attacker2 = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.players.p1.hand = [C094]
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "相手アタック")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "094フラッシュ")
    assert(effectiveBp(s2, "p1", sp2) === before + 2000, `094-e2: BP+2000（${before}→${effectiveBp(s2, "p1", sp2)}）`)
}

console.log("=== 13. BS41-CP03 輝石十二晶 九月聖者ムーン・ジェナーロ（e1【煌封印】 / e2 破壊耐性 / e3 条件無視煌臨 / e4【奇跡の奥義・天】アクセル封じ） ===")
{
    assert(getCard(CP03).effects.some((e) => e.kind === "kourinSoulToLife" && e.keyword === "koufuuin"), "CP03-e1: 【煌封印】")
    assert(getCard(CP03).effects.some((e) => e.kind === "kourinOntoGrant"), "CP03-e3: 条件無視煌臨")
    // e2: 効果で破壊されない
    const s = game("cp03-e2", "main")
    const sp = put(s, "p1", CP03, coresForLv(CP03, 1))
    s.players.p2.hand = [TEST_DESTROY]
    s.turnPlayer = "p2"
    s.phase = "attack"
    const attacker = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手破壊マジック")
    assert(s.players.p1.field.spirits.includes(sp), "CP03-e2: 効果で破壊されない")
    // e1+e3: 条件の合わないカード（BS41-058 煌臨：天霊＆コスト5以上）も条件無視で重ねられ、
    // 【煌封印】で[ソウルコア]をトラッシュでなくライフに置ける
    const sK = game("cp03-e1-e3", "attack", true)
    const hostK = put(sK, "p1", CP03, coresForLv(CP03, 1))
    put(sK, "p2", VANILLA, 1)
    sK.players.p1.hand = [C058]
    openOwnFlash(sK)
    assert(handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostK.instanceId }) === null, "CP03-e3: 条件無視で煌臨を宣言できる")
    assert(sK.pendingChoice?.options?.join("/") === "トラッシュに置く/ライフに置く", "CP03-e1: [ソウルコア]の置き先を聞かれる")
    assert(handleAction(sK, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    assert(hostK.cardId === C058 && hostK.kourinOrigins?.[0] === CP03, "CP03-e3: 条件を無視して重なった")
    assert((sK.players.p1.soulCore?.zone as string | undefined) === "life" && sK.players.p1.life === 6, "CP03-e1: [ソウルコア]をライフに置いてライフ+1")
    // e4: 自分の場のシンボルが青のみ3つ以上で、シンボル1つの自分のスピリットがアタック中、相手は手札の【アクセル】を使えない
    const s2 = game("cp03-e4")
    put(s2, "p1", CP03, coresForLv(CP03, 1)) // 青シンボル1
    const battler = put(s2, "p1", BLUE1, 1) // 青シンボル1
    put(s2, "p1", PIRATE, 1) // 青シンボル1（合計3・青のみ）
    assert(handleAction(s2, "p1", { type: "attack", instanceId: battler.instanceId }) === null, "シンボル1つのスピリットでアタック")
    assert(handAccelUseDenial(s2, "p2", getCard(ACCEL)) !== null, "CP03-e4: 相手は手札の【アクセル】を使用できない")
    // 動かない: 青以外のシンボルがあると封じない
    const s3 = game("cp03-e4-red")
    put(s3, "p1", CP03, coresForLv(CP03, 1))
    const battler3 = put(s3, "p1", BLUE1, 1)
    put(s3, "p1", PIRATE, 1)
    put(s3, "p1", VANILLA, 1) // 赤シンボル
    assert(handleAction(s3, "p1", { type: "attack", instanceId: battler3.instanceId }) === null, "アタック2")
    assert(handAccelUseDenial(s3, "p2", getCard(ACCEL)) === null, "CP03-e4: 青以外のシンボルがあると封じない")
    // 動かない: 青シンボル2つでは封じない
    const s4 = game("cp03-e4-two")
    put(s4, "p1", CP03, coresForLv(CP03, 1))
    const battler4 = put(s4, "p1", BLUE1, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: battler4.instanceId }) === null, "アタック3")
    assert(handAccelUseDenial(s4, "p2", getCard(ACCEL)) === null, "CP03-e4: 青シンボル2つでは封じない")
}

console.log("=== 14. BS41-RV011 海賊王レヴィアダン（e1 バースト効果持ちアタックでライフ不減＋召喚 / e2 Lv2アタック時海賊名召喚して回復） ===")
{
    const s = game("rv011-e1")
    placeBurst(s, "p1", RV011)
    const attacker = put(s, "p2", C064, coresForLv(C064, 1)) // 効果持ち
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, "バースト発動前にライフが1減った")
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const ans = pc.options !== undefined ? { option: pc.options[0]! } : pc.cardIndices !== undefined ? { cardIndex: pc.cardIndices[0]! } : { instanceId: pc.candidates[0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV011), "RV011-e1: 効果発揮後に無償召喚された")
    // このターンの間、効果を持つスピリットのアタックではライフが減らない
    const attacker2 = put(s, "p2", C065, coresForLv(C065, 1))
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "2体目アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス3")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス4")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける2")
    assert(s.players.p1.life === 4, "RV011-e1: 効果を持つスピリットのアタックではライフが減らない")
    // 効果を持たないスピリットのアタックでは減る
    const attacker3 = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "3体目アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス5")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス6")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける3")
    assert(s.players.p1.life === 3, "RV011-e1: 効果を持たないスピリットのアタックではライフが減る")
    // e2: Lv2アタック時に手札の海賊名を召喚して回復する
    const s2 = game("rv011-e2")
    const sp2 = put(s2, "p1", RV011, coresForLv(RV011, 2))
    s2.players.p1.hand = [PIRATE]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "RV011アタック")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === PIRATE), "RV011-e2: 手札の海賊名を召喚")
    assert(!sp2.isRested, "RV011-e2: このスピリットは回復した")
    // 動かない: Lv1では召喚も回復もしない
    const s3 = game("rv011-e2-lv1")
    const sp3 = put(s3, "p1", RV011, coresForLv(RV011, 1))
    s3.players.p1.hand = [PIRATE]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "Lv1アタック")
    assert(!s3.players.p1.field.spirits.some((x) => x.cardId === PIRATE) && sp3.isRested, "RV011-e2: Lv1では発揮しない")
}

console.log("=== 15. BS41-RV012 神凰兵フェニックス・ゴレム（e1 煌臨：コスト6以上＆Lv3 / e2-e3 召喚・煌臨時ネクサス配置 / e4 Lv2煌臨中アタック時ネクサス破壊で回復＋5枚破棄） ===")
{
    const s = game("rv012-e2", "main")
    s.players.p1.hand = [RV012, BLUE_NEXUS, BLUE_NEXUS2]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV012を召喚")
    assert(s.players.p1.field.nexuses.length === 2, "RV012-e2: 手札のネクサスを好きなだけ配置")
    // e1+e3: コスト6以上Lv3に煌臨し、煌臨時にも配置できる
    const s2 = game("rv012-e1-e3")
    const lv2Host = put(s2, "p1", C070, coresForLv(C070, 2)) // コスト7・Lv2
    const host = put(s2, "p1", C070, coresForLv(C070, 3))
    s2.players.p1.hand = [RV012, BLUE_NEXUS]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lv2Host.instanceId }) !== null, "RV012-e1: Lv3でなければ煌臨できない")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RV012-e1: コスト6以上Lv3に煌臨")
    assert(host.cardId === RV012, "重なった")
    assert(s2.players.p1.field.nexuses.some((x) => x.cardId === BLUE_NEXUS), "RV012-e3: 煌臨時にもネクサスを配置")
    // e4: Lv2で煌臨中のアタック時、自分のネクサスを破壊して回復＋相手デッキ5枚破棄
    const s3 = game("rv012-e4")
    const sp3 = put(s3, "p1", RV012, coresForLv(RV012, 2), [C070])
    put(s3, "p1", BLUE_NEXUS, 0)
    const oppDeckBefore = s3.players.p2.deck.length
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "RV012アタック")
    assert(s3.players.p1.field.nexuses.length === 0, "RV012-e4: 自分のネクサスを破壊した")
    assert(!sp3.isRested, "RV012-e4: 回復した")
    assert(s3.players.p2.deck.length === oppDeckBefore - 5, "RV012-e4: 相手デッキを上から5枚破棄")
    // 動かない: 煌臨中でなければ発揮しない
    const s4 = game("rv012-e4-no")
    const sp4 = put(s4, "p1", RV012, coresForLv(RV012, 2))
    put(s4, "p1", BLUE_NEXUS, 0)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: sp4.instanceId }) === null, "RV012アタック（煌臨中ではない）")
    assert(s4.players.p1.field.nexuses.length === 1 && sp4.isRested, "RV012-e4: 煌臨中ではないと発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1894）")
