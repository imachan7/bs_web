// smoke パート1872（煌臨編 段1 u07a：BS40-007 / BS40-039 / BS40-049 / BS40-051 / BS40-073 / BS40-RV009 / SD37-006 / SD37-011 / SD37-012）
// 既存部品のみで組んだ9枚の基本動作・不発条件および Q6411（ヨフィエル ライフ1・ソウルコアのみでの《煌臨》）・
// Q24215（寅の穴 重複しない）・天使エンジュ（自身に重ねるときのみ回復）を検証する
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C007 = "BS40-007" // 古代王者シアッチ・ミーケロン（赤・コスト5）
const C039 = "BS40-039" // 戦乙女機オルトリンデ（白・コスト5）
const C049 = "BS40-049" // 智天使ヨフィエル（黄・天霊・コスト5）
const C051 = "BS40-051" // ペンタン皇帝アンプルール77世（黄・コスト5）
const C073 = "BS40-073" // 墜落戦艦遺跡（白ネクサス・コスト4）
const RV009 = "BS40-RV009" // 天使エンジュ（黄・天霊・コスト3）
const S006 = "SD37-006" // ルビークロージャガー（赤・コスト5）
const S011 = "SD37-011" // 寅の穴（赤ネクサス・コスト4）
const S012 = "SD37-012" // アドベントドロー（赤マジック・コスト4）

// 補助カード（《煌臨》持ち・アルティメット・バニラ・マジック）
const K_GREEN = "BS40-031" // 煌牙狼ウルフズベリア（緑・《煌臨：コスト3以上》）
const K_PURPLE = "BS40-019" // 魔界騎士ジャズワース（紫・《煌臨：紫＆コスト3以上》）
const K_WHITE = "BS40-CP07" // 防衛皇ガンドバイソン（白・《煌臨：コスト5以上》）
const K_TENREI = "BS40-053" // 煌天使レジエル（黄・天霊・《煌臨：黄＆コスト3以上》）
const K_RED = "BS40-CP04" // 煌龍皇エグゼシードラゴン（赤・《煌臨：コスト5以上》）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤U・Lv3 BP6000 / Lv4 BP10000）
const PURPLE_HOST = "BS09-X36" // 魔界七将ベルドゴール（紫・コスト3）
const HOST5 = "BS10-028" // マタンゴル（緑・コスト5・バニラ）
const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000 / Lv2 BP3000）
const RED0 = "BS01-001" // ゴラドン（赤・コスト0・Lv1 BP1000 / Lv2 BP3000）
const RED_DRAW = "BS01-117" // ダブルドロー（赤マジック・2枚ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C007).name === "古代王者シアッチ・ミーケロン" && getCard(C007).colors[0] === "red", "007")
    assert(getCard(C039).name === "戦乙女機オルトリンデ" && getCard(C039).colors[0] === "white", "039")
    assert(getCard(C049).name === "智天使ヨフィエル" && getCard(C049).family.includes("天霊"), "049")
    assert(getCard(C051).name === "ペンタン皇帝アンプルール77世" && getCard(C051).colors[0] === "yellow", "051")
    assert(getCard(C073).name === "墜落戦艦遺跡" && getCard(C073).type === "nexus", "073")
    assert(getCard(RV009).name === "天使エンジュ" && getCard(RV009).family.includes("天霊"), "RV009")
    assert(getCard(S006).name === "ルビークロージャガー" && getCard(S006).colors[0] === "red", "SD37-006")
    assert(getCard(S011).name === "寅の穴" && getCard(S011).type === "nexus", "SD37-011")
    assert(getCard(S012).name === "アドベントドロー" && getCard(S012).type === "magic", "SD37-012")
    assert(hasKeyword(K_GREEN, "kourin") && getCard(K_GREEN).colors[0] === "green", "K_GREEN")
    assert(hasKeyword(K_PURPLE, "kourin") && getCard(K_PURPLE).colors[0] === "purple", "K_PURPLE")
    assert(hasKeyword(K_WHITE, "kourin") && getCard(K_WHITE).colors[0] === "white", "K_WHITE")
    assert(hasKeyword(K_TENREI, "kourin") && getCard(K_TENREI).family.includes("天霊"), "K_TENREI")
    assert(hasKeyword(K_RED, "kourin") && getCard(K_RED).colors[0] === "red", "K_RED")
    assert(getCard(ULT).type === "ultimate" && getCard(RED_DRAW).name === "ダブルドロー", "ULT/RED_DRAW")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS40-007 古代王者シアッチ・ミーケロン ===")
{
    // e1: アタック時BP+7000 / e2: スピリット/アルティメット指定アタック
    const s = game("007-atk")
    const me = put(s, "p1", C007, 1) // Lv1 BP5000
    const oppUlt = put(s, "p2", ULT, 1) // Lv3 BP6000
    assert(effectiveBp(s, "p1", me) === 5000, "アタック前はBP5000")
    assert(
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null,
        "アルティメットを指定アタックできる",
    )
    assert(effectiveBp(s, "p1", me) === 12000, "アタック中はBP+7000で12000")
}
{
    // e3: Lv2・自分のアタックステップに緑の《煌臨》を重ねるときボイドからコア2個
    const s = game("007-kourin")
    const me = put(s, "p1", C007, 2) // Lv2
    const host = put(s, "p1", HOST5, 2)
    s.players.p1.hand = [K_GREEN]
    const before = me.cores + host.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "緑を煌臨")
    assert(me.cores + host.cores === before + 2, "ボイドからコア2個が自分のスピリットに置かれた")
}
{
    // 不発: 赤の《煌臨》では増えない / Lv1では増えない
    const s = game("007-neg")
    const me = put(s, "p1", C007, 2)
    const host = put(s, "p1", HOST5, 2)
    s.players.p1.hand = [K_RED]
    const before = me.cores + host.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "赤を煌臨")
    assert(me.cores + host.cores === before, "緑でないのでコアは増えない")

    const s2 = game("007-lv1")
    const meLv1 = put(s2, "p1", C007, 1) // Lv1
    const host2 = put(s2, "p1", HOST5, 2)
    s2.players.p1.hand = [K_GREEN]
    const before2 = meLv1.cores + host2.cores
    assert(handleAction(s2, "p1", { type: "attack", instanceId: meLv1.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "緑を煌臨")
    assert(meLv1.cores + host2.cores === before2, "Lv1では増えない")
}

console.log("=== 2. BS40-039 戦乙女機オルトリンデ ===")
{
    // e1: 召喚時に相手のアルティメットを手札に戻す
    const s = game("039-summon")
    s.phase = "main"
    put(s, "p2", ULT, 1)
    s.players.p1.hand = [C039]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "オルトリンデ召喚")
    assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.hand.includes(ULT), "相手アルティメットを手札に戻した")
}
{
    // e2: 【超装甲：紫/緑】
    const s = game("039-armor")
    const me = put(s, "p1", C039, 1)
    const purpleSrc = put(s, "p2", PURPLE_HOST, 1)
    const greenSrc = put(s, "p2", HOST5, 1)
    const redSrc = put(s, "p2", RED1, 1)
    resolveAction(s, "p2", purpleSrc, { type: "destroy", count: 1, filter: {} })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "紫の効果を受けない")
    resolveAction(s, "p2", greenSrc, { type: "exhaust", count: 1, filter: {} })
    assert(!me.isRested, "緑の効果を受けない")
    resolveAction(s, "p2", redSrc, { type: "destroy", count: 1, filter: {} })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "赤の効果は受けて破壊される")
}
{
    // e3: Lv2・自分のアタックステップに紫の《煌臨》を重ねるとき2枚ドロー
    const s = game("039-kourin")
    const me = put(s, "p1", C039, 2) // Lv2
    const host = put(s, "p1", PURPLE_HOST, 2)
    s.players.p1.hand = [K_PURPLE]
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "紫を煌臨")
    // オルトリンデの2枚ドロー + ジャズワース自身の煌臨時2枚ドロー = 4枚
    assert(s.players.p1.hand.length === 4, "紫の煌臨でオルトリンデの2枚ドローが発火した")

    // 不発: Lv1ではオルトリンデの2枚ドローは発火しない（ジャズワースの2枚のみ）
    const s2 = game("039-lv1")
    const meLv1 = put(s2, "p1", C039, 1) // Lv1
    const host2 = put(s2, "p1", PURPLE_HOST, 2)
    s2.players.p1.hand = [K_PURPLE]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: meLv1.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "紫を煌臨")
    assert(s2.players.p1.hand.length === 2, "Lv1ではオルトリンデのドローは発火しない")
}

console.log("=== 3. BS40-049 智天使ヨフィエル（Q6411含む） ===")
{
    // e1: 回復状態で相手の効果を受けない / e2: 自分の天霊すべてBP+3000
    const s = game("049-imm-bp")
    const yof = put(s, "p1", C049, 1) // Lv1 BP4000 → +3000 = 7000
    const enju = put(s, "p1", RV009, 1) // Lv1 BP2000 → +3000 = 5000
    const other = put(s, "p1", RED1, 1) // 非天霊 BP1000
    const redSrc = put(s, "p2", RED1, 1)
    assert(effectiveBp(s, "p1", yof) === 7000, "ヨフィエル自身のBP+3000")
    assert(effectiveBp(s, "p1", enju) === 5000, "他の天霊もBP+3000")
    assert(effectiveBp(s, "p1", other) === 1000, "非天霊は変わらない")
    resolveAction(s, "p2", redSrc, { type: "destroy", count: 1, filter: { minBp: 6000 } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === yof.instanceId), "回復状態では相手の効果を受けない")
    yof.isRested = true
    resolveAction(s, "p2", redSrc, { type: "destroy", count: 1, filter: { minBp: 6000 } })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === yof.instanceId), "疲労状態なら相手の効果を受ける")
}
{
    // e3 + Q6411: ライフ1（[ソウルコア]のみ）の状態で《煌臨》しても、先にボイドからライフ+1されるため敗北せず《煌臨》できる
    const s = game("049-q6411")
    const yof = put(s, "p1", C049, 2) // Lv2
    const host = put(s, "p1", HOST5, 2)
    s.players.p1.life = 1
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = [K_GREEN]
    assert(handleAction(s, "p1", { type: "attack", instanceId: yof.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "ライフ1(ソウルコアのみ)で煌臨できる(Q6411)")
    assert(s.winner === null, "敗北していない")
    assert(s.players.p1.life === 1, "ボイドから+1した後にソウルコアがトラッシュへ移動してライフ1")
    const scZone: string | undefined = s.players.p1.soulCore?.zone
    assert(scZone === "trash", "ソウルコアはトラッシュへ移動")
    assert(host.cardId === K_GREEN, "煌臨が成立した")

    // 不発: Lv1ではライフが増えない
    const s2 = game("049-lv1")
    const yofLv1 = put(s2, "p1", C049, 1) // Lv1
    const host2 = put(s2, "p1", HOST5, 2)
    s2.players.p1.life = 3
    s2.players.p1.hand = [K_GREEN]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: yofLv1.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "煌臨")
    assert(s2.players.p1.life === 3, "Lv1ではライフは増えない")
}

console.log("=== 4. BS40-051 ペンタン皇帝アンプルール77世 ===")
{
    // e1: 【バースト：自分のライフ減少後】ライフ+1 → ノーコスト召喚
    const s = game("051-burst")
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", RED1, 1)
    placeBurst(s, "p1", C051)
    s.players.p1.life = 4
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, "ライフ4→3→バーストで+1されて4")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C051), "バーストからノーコスト召喚された")
}
{
    // e2: Lv2・相手のアタックステップに白の《煌臨》を重ねるとき、自分のスピリット1体とライフに1個ずつ
    const s = game("051-kourin")
    s.turnPlayer = "p2"
    const pent = put(s, "p1", C051, 2) // Lv2
    const host = put(s, "p1", HOST5, 2)
    const attacker = put(s, "p2", RED1, 1)
    s.players.p1.hand = [K_WHITE]
    s.players.p1.life = 3
    const beforeCores = pent.cores + host.cores
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "白を煌臨")
    assert(pent.cores + host.cores === beforeCores + 1, "自分のスピリットにボイドから1個置かれた")
    assert(s.players.p1.life === 4, "自分のライフにボイドから1個置かれた")

    // 不発: 自分のアタックステップでは働かない
    const s2 = game("051-own-turn")
    const pent2 = put(s2, "p1", C051, 2)
    const host2 = put(s2, "p1", HOST5, 2)
    s2.players.p1.hand = [K_WHITE]
    s2.players.p1.life = 3
    const before2 = pent2.cores + host2.cores
    assert(handleAction(s2, "p1", { type: "attack", instanceId: pent2.instanceId }) === null, "p1アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "白を煌臨")
    assert(pent2.cores + host2.cores === before2 && s2.players.p1.life === 3, "自分のアタックステップでは増えない")
}

console.log("=== 5. BS40-073 墜落戦艦遺跡 ===")
{
    // e1: 自分のエンドステップに《煌臨》していればソウルコアをリザーブに戻し、次の相手ターン終了まで自スピリットBP+5000
    const s = game("073-end")
    put(s, "p1", C073, 1)
    const host = put(s, "p1", HOST5, 2)
    const ally = put(s, "p1", RED1, 1) // Lv1 BP1000
    s.players.p1.hand = [K_GREEN]
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨してソウルコアがトラッシュへ")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュにある")
    // バトルを終わらせてターン終了（エンドステップ発火）
    s.battle = null
    endTurn(s)
    assert(s.players.p1.soulCore?.zone === "reserve", "エンドステップでソウルコアがリザーブに戻った")
    // 次の相手のターン中
    assert(s.turnPlayer === "p2", "p2のターンになった")
    assert(effectiveBp(s, "p1", ally) === 6000, "次の相手ターン中は自スピリットBP+5000")
    // 相手のターンが終わると切れる
    endTurn(s)
    assert(s.turnPlayer === "p1", "p1のターンに戻った")
    assert(effectiveBp(s, "p1", ally) === 1000, "相手ターン終了でBP+5000が切れた")

    // 不発: このターンに《煌臨》していなければソウルコアは戻らない
    const s2 = game("073-no-kourin")
    put(s2, "p1", C073, 1)
    const ally2 = put(s2, "p1", RED1, 1)
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores = 1
    endTurn(s2)
    assert(s2.players.p1.soulCore?.zone === "trash", "煌臨していなければ戻らない")
    assert(effectiveBp(s2, "p1", ally2) === 1000, "BPも上がらない")
}
{
    // e2: Lv2 相手のスピリット/マジックの効果で相手の手札が増えたとき、増えた枚数ぶんドロー
    const s = game("073-draw")
    put(s, "p1", C073, 1) // Lv2 (コア1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [RED_DRAW]
    const before = s.players.p1.hand.length
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がダブルドローで2枚引く")
    assert(s.players.p1.hand.length === before + 2, "増えた2枚ぶん自分も2枚ドローした")

    // 不発: Lv1（コア0）ではドローしない
    const s2 = game("073-lv1")
    put(s2, "p1", C073, 0) // Lv1
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand = [RED_DRAW]
    const before2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がダブルドロー")
    assert(s2.players.p1.hand.length === before2, "Lv1ではドローしない")
}

console.log("=== 6. BS40-RV009 天使エンジュ ===")
{
    // e1: このスピリットに《煌臨》で系統：「天霊」を重ねるとき回復する
    const s = game("rv009-self")
    const enju = put(s, "p1", RV009, 2)
    s.players.p1.hand = [K_TENREI]
    assert(handleAction(s, "p1", { type: "attack", instanceId: enju.instanceId }) === null, "エンジュがアタックして疲労")
    assert(enju.isRested, "アタックで疲労している")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: enju.instanceId }) === null, "エンジュに天霊を煌臨")
    assert(!enju.isRested, "エンジュに天霊を重ねたので回復した")
}
{
    // 不発: 別のスピリットに天霊を重ねても、疲労しているエンジュは回復しない（eventTargetIsSelf）
    const s = game("rv009-other-host")
    const enju = put(s, "p1", RV009, 2)
    const yof = put(s, "p1", C049, 2)
    enju.isRested = true
    s.players.p1.hand = [K_TENREI]
    assert(handleAction(s, "p1", { type: "attack", instanceId: yof.instanceId }) === null, "ヨフィエルがアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: yof.instanceId }) === null, "別スピリットに天霊を煌臨")
    assert(enju.isRested, "自身以外の煌臨ではエンジュは回復しない")

    // 不発: エンジュに非天霊（緑）を重ねても回復しない
    const s2 = game("rv009-non-tenrei")
    const enju2 = put(s2, "p1", RV009, 2)
    s2.players.p1.hand = [K_GREEN]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: enju2.instanceId }) === null, "エンジュがアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: enju2.instanceId }) === null, "非天霊を煌臨")
    assert(enju2.isRested, "天霊でないので回復しない")
}
{
    // e2: Lv2・破壊時ターン1回、回復状態でフィールドに残る（2回目は破壊される／Lv1は残らない）
    const s = game("rv009-revive")
    const enju = put(s, "p1", RV009, 2) // Lv2
    enju.isRested = true
    destroySpirit(s, "p1", enju.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === enju.instanceId) && !enju.isRested, "1回目の破壊は回復状態で残る")
    destroySpirit(s, "p1", enju.instanceId)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === enju.instanceId), "同ターン2回目は破壊される")

    const s2 = game("rv009-lv1")
    const enjuLv1 = put(s2, "p1", RV009, 1) // Lv1
    destroySpirit(s2, "p1", enjuLv1.instanceId)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === enjuLv1.instanceId), "Lv1では残らない")
}

console.log("=== 7. SD37-006 ルビークロージャガー ===")
{
    // e1: 召喚時にトラッシュの《煌臨》持ちスピリット1枚を手札に戻す（非《煌臨》は戻さない）
    const s = game("sd006-summon")
    s.phase = "main"
    s.players.p1.hand = [S006]
    s.players.p1.trashCards = [RED1, K_GREEN]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "ルビークロージャガー召喚")
    assert(s.players.p1.hand.includes(K_GREEN) && !s.players.p1.hand.includes(RED1), "煌臨持ちスピリットだけを手札に戻した")

    // e2: Lv2 アタック時 BP6000以下の相手のスピリット/アルティメット1体を破壊
    s.phase = "attack"
    const jag = s.players.p1.field.spirits.find((x) => x.cardId === S006)!
    const oppUlt = put(s, "p2", ULT, 1) // Lv3 BP6000
    assert(handleAction(s, "p1", { type: "attack", instanceId: jag.instanceId }) === null, "Lv2でアタック")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "BP6000以下のアルティメットを破壊")

    // 不発: BP10000（Lv4）は破壊できない
    const s2 = game("sd006-neg")
    const jag2 = put(s2, "p1", S006, 3) // Lv2
    const bigUlt = put(s2, "p2", ULT, 3) // Lv4 BP10000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: jag2.instanceId }) === null, "アタック")
    assert(s2.players.p2.field.ultimates.some((x) => x.instanceId === bigUlt.instanceId), "BP6000超は破壊されない")
}

console.log("=== 8. SD37-011 寅の穴（Q24215 重複しない含む） ===")
{
    // e1 + Q24215: 2枚あっても《煌臨》1回につき破壊は1体のみ（重複しない）
    const s = game("sd011-q24215")
    put(s, "p1", S011, 0)
    put(s, "p1", S011, 0)
    const host = put(s, "p1", HOST5, 2)
    put(s, "p2", RED1, 1) // BP1000
    put(s, "p2", RED0, 1) // BP1000
    s.players.p1.hand = [K_GREEN]
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    assert(s.players.p2.field.spirits.length === 1, "寅の穴2枚でも重複せず1体だけ破壊(Q24215)")

    // 不発: 相手のアタックステップでは働かない
    const s2 = game("sd011-opp-turn")
    s2.turnPlayer = "p2"
    put(s2, "p1", S011, 0)
    const host2 = put(s2, "p1", HOST5, 2)
    const oppAtk = put(s2, "p2", RED1, 1)
    s2.players.p1.hand = [K_GREEN]
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "相手アタックステップに煌臨")
    assert(s2.players.p2.field.spirits.length === 1, "相手のアタックステップでは破壊しない")
}
{
    // e2: Lv2 フラッシュ『相手のアタックステップ』疲労させてアタック中のBP5000以下スピリット/アルティメット破壊
    const s = game("sd011-flash")
    s.turnPlayer = "p2"
    const hole = put(s, "p1", S011, 2) // Lv2
    const oppAtk = put(s, "p2", RED1, 1) // BP1000
    const oppWait = put(s, "p2", RED0, 1) // 非アタック中
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック")
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: hole.instanceId, effectId: "SD37-011-e2" }) === null,
        "寅の穴Lv2フラッシュ起動",
    )
    assert(hole.isRested, "寅の穴が疲労した")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "アタック中の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppWait.instanceId), "非アタック中のスピリットは無事")
}

console.log("=== 9. SD37-012 アドベントドロー ===")
{
    // e1: バースト（ライフ減少後）BP合計7000まで好きなだけ破壊 → コストを支払ってメイン効果発揮
    const s = game("sd012-burst")
    s.turnPlayer = "p2"
    const atk = put(s, "p2", RED1, 2) // BP3000
    const sub = put(s, "p2", RED0, 2) // BP3000 (合計6000 <= 7000)
    placeBurst(s, "p1", S012)
    s.players.p1.deck = [RED1, RED0, K_GREEN, RED1, RED0, RED1]
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "BP3000を破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sub.instanceId), "合計6000なのでもう1体も破壊")
    // 非対話では thenPay:"main" + 先頭モード（3枚オープン）が実行され、2枚ドロー + 煌臨1枚手札 = 3枚
    assert(s.players.p1.hand.includes(K_GREEN), "メイン効果のオープンで煌臨持ちを手札に加えた")
    assert(s.players.p1.hand.length === 3, "2枚ドロー + 1枚回収で手札3枚")
}
{
    // e2: メイン効果で「オープンしない」を選べる（対話）
    const s = game("sd012-main-decline", true)
    s.phase = "main"
    s.players.p1.hand = [S012]
    s.players.p1.deck = [RED1, RED0, K_GREEN, RED1, RED0, RED1]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "アドベントドロー使用")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "オープンするかの選択が出る")
    const decline = s.pendingChoice!.options![1]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: decline }) === null, "オープンしないを選ぶ")
    assert(s.players.p1.hand.length === 2, "2枚ドローだけで終了")
    assert(s.players.p1.deck.length === 4, "デッキは3枚オープンされていない")
}

console.log("✅ part1872 全テスト通過")
