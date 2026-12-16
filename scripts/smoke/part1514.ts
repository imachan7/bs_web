// smoke パート1514（BSC20_24 u26：F3 simultaneous endBattle＋条件つきreturn、BSC22-146 triggerSwap のアルティメット対応、F35 お互いのネクサスすべてへの相手スピリット／アルティメット効果免疫）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const LARK_R = "BSC22-145" // ラークドライブ（リバイバル・白・マジック・コスト6）
const LARK_OLD = "BS01-148" // ラークドライブ（旧・白・マジック・コスト6・endBattle）
const ATK_SHIFT = "BSC22-146" // アタックシフト（白・マジック・コスト7）
const ODIN_R = "BSC22-X04" // 要塞皇オーディーン（リバイバル・白・スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BATTLE_END_SP = "BS02-050" // コリスタル（黄・バトル終了時に自壊）
const U_BLOCKER = "BS25-056" // 緑アルティメット（Lv4ブロック時Uトリガー回復）
const KYOSHU_SP = "BS07-051" // 強襲：1 持ち（青・Lv2）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const NEXUS_BREAKER_SP = "BS01-011" // 召喚時ネクサス1つ破壊（赤・スピリット）
const BUSTER_SPEAR = "BS01-114" // バスタースピア（赤・マジック・ネクサス1つ破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LARK_R).name === "ラークドライブ" && getCard(LARK_R).type === "magic", "LARK_R は BSC22-145")
    assert(getCard(LARK_OLD).name === "ラークドライブ" && getCard(LARK_OLD).type === "magic", "LARK_OLD は BS01-148")
    assert(getCard(ATK_SHIFT).name === "アタックシフト" && getCard(ATK_SHIFT).type === "magic", "ATK_SHIFT は BSC22-146")
    assert(getCard(ODIN_R).name === "要塞皇オーディーン" && getCard(ODIN_R).type === "spirit", "ODIN_R は BSC22-X04")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA は BS01-002")
    assert(getCard(BATTLE_END_SP).type === "spirit", "BS02-050 はスピリット")
    assert(getCard(U_BLOCKER).type === "ultimate", "BS25-056 はアルティメット")
    assert(getCard(KYOSHU_SP).type === "spirit", "BS07-051 はスピリット")
    assert(getCard(NEXUS).type === "nexus", "BS01-098 はネクサス")
    assert(getCard(NEXUS_BREAKER_SP).type === "spirit", "BS01-011 はスピリット")
    assert(getCard(BUSTER_SPEAR).name === "バスタースピア" && getCard(BUSTER_SPEAR).type === "magic", "BS01-114 はバスタースピア")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F3 動く：BSC22-145 をソウルコア支払いで対話使用 → バトル終了前に戻す対象を指定し、バトル即終了＋onBattleEnd発揮 ===")
{
    const s = game("f3-work", true)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const atk = putSpirit(s, "p1", BATTLE_END_SP, 1)
    const sidekick = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [LARK_R]
    s.players.p2.soulCore = { zone: "reserve" }
    const lifeBefore = s.players.p2.life

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.battle !== null && s.isFlashTiming, "アタック宣言後のフラッシュ①")
    // p2 がフラッシュで BSC22-145 をソウルコア支払いで使用
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(s.pendingChoice !== null, "ソウルコア支払い時はバトル終了前に戻す対象の選択待ちになる")
    assert(s.battle !== null, "対象選択中はまだバトルが終了していない（同時指定）")
    assert(s.pendingChoice!.candidates.includes(sidekick.instanceId), "候補に p1 のスピリットが含まれる")

    handleAction(s, "p2", { type: "resolveChoice", instanceId: sidekick.instanceId })
    assert(s.battle === null, "選択後にバトルがただちに終了する")
    assert(s.players.p2.life === lifeBefore, "ライフダメージは発生しない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sidekick.instanceId), "指定したスピリットが手札に戻っている")
    assert(s.players.p1.hand.includes(VANILLA), "手札に戻ったカードが入っている")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "バトル終了時効果（コリスタル自壊）が発揮した（Q26158）")
}

console.log("=== 2. F3 動かない：BSC22-145 をソウルコア未使用で使うと戻らずバトル終了のみ ===")
{
    const s = game("f3-no-soul", true)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const sidekick = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [LARK_R]
    s.players.p2.soulCore = { zone: "trash" }

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: false })
    assert(s.pendingChoice === null, "ソウルコア未使用では戻す選択が出ない")
    assert(s.battle === null, "バトルは終了する")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sidekick.instanceId), "相手スピリットは戻らない")
}

console.log("=== 3. 既存 endBattle（BS01-148）でもバトル終了時効果が発揮する（挙動変更の確認） ===")
{
    const s = game("old-endbattle-onbattleend", false)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const atk = putSpirit(s, "p1", BATTLE_END_SP, 1)
    s.players.p2.hand = [LARK_OLD]

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.battle === null, "BS01-148 でバトルが終了する")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "既存の endBattle でもコリスタルの『バトル終了時』効果が発揮する")
}

console.log("=== 4. BSC22-146 アタックシフト：動く（アルティメットのブロック時効果がアタック時に発揮） ===")
{
    const s = game("shift-work", false)
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const ult = putUltimate(s, "p1", U_BLOCKER, 3) // Lv4（コスト3個）ブロック時Uトリガーヒットで回復
    s.players.p1.hand = [ATK_SHIFT]
    // p2 デッキ上はコスト1（VANILLA）なのでコスト5のアルティメットのUトリガーが必ずヒットする
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(!ult.isRested, "BSC22-146 によりアルティメットの『ブロック時』効果がアタック時に発揮して回復した")
}

console.log("=== 5. BSC22-146 アタックシフト：動かない（未使用ではアルティメットのブロック時効果はアタック時に発揮しない） ===")
{
    const s = game("shift-none", false)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const ult = putUltimate(s, "p1", U_BLOCKER, 3)
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(ult.isRested, "BSC22-146 未使用ではアルティメットの『ブロック時』効果はアタック時に発揮しない")
}

console.log("=== 6. F35 動く：Lv2 要塞皇オーディーンがいると、相手のスピリット効果は両陣営のネクサスに届かず、相手の【強襲】も不可、自分の効果は相手ネクサスに届く ===")
{
    const s = game("f35-work", true)
    s.phase = "main"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    putSpirit(s, "p1", ODIN_R, 3) // Lv2（3コア）
    const p1Nx = putNexus(s, "p1", NEXUS, 1)
    const p2Nx = putNexus(s, "p2", NEXUS, 1)

    // 相手（p2）のスピリット効果でのネクサス破壊：両陣営のネクサスとも候補から除外され破壊されない
    const p2Sp = putSpirit(s, "p2", NEXUS_BREAKER_SP, 1)
    resolveAction(s, "p2", p2Sp, { type: "destroy", nexus: "only", anySide: true, count: 1 })
    assert(s.pendingChoice === null, "相手スピリット効果ではネクサスが候補にならず選択待ちも出ない")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === p1Nx.instanceId), "p1 のネクサスは破壊されない")
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === p2Nx.instanceId), "p2 のネクサスも相手自身のスピリット効果を受けない")

    // 相手（p2）のスピリット効果でのネクサスバウンス・コア除去・疲労も届かない
    resolveAction(s, "p2", p2Sp, { type: "return", to: "hand", nexus: "only", count: 1 })
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === p1Nx.instanceId), "相手スピリット効果でネクサスは手札に戻らない")
    resolveAction(s, "p2", p2Sp, { type: "removeCores", from: ["field"], target: "all", count: 1, to: "reserve" })
    assert(p1Nx.cores === 1, "相手スピリット効果でネクサスのコアは取り除かれない")
    resolveAction(s, "p2", p2Sp, { type: "exhaust", nexus: "only", count: 1 })
    assert(!p1Nx.isRested, "相手スピリット効果でネクサスは疲労しない")

    // Q11779：相手（p2）の【強襲】持ちスピリットがアタックしても、p2 自身のネクサスを疲労させるコストが払えない
    s.phase = "attack"
    const p2Kyoshu = putSpirit(s, "p2", KYOSHU_SP, 3) // Lv2 で強襲:1
    handleAction(s, "p2", { type: "attack", instanceId: p2Kyoshu.instanceId })
    assert(s.pendingChoice === null, "Q11779：相手スピリットの【強襲】は自分のネクサスを疲労させられず発動確認も出ない")
    assert(!p2Nx.isRested && p2Kyoshu.isRested, "Q11779：p2 のネクサスは疲労せず、強襲スピリットも回復しない")

    // Q11778：自分（p1）のスピリット効果は相手（p2）のネクサスに届く
    s.battle = null
    s.isFlashTiming = false
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const p1Sp = putSpirit(s, "p1", NEXUS_BREAKER_SP, 1)
    resolveAction(s, "p1", p1Sp, { type: "destroy", nexus: "only", count: 1 })
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === p2Nx.instanceId), "Q11778：自分のスピリット効果は相手のネクサスを破壊できる")
}

console.log("=== 7. F35 動かない：Lv1 では保護なし／Lv2 でも相手マジック効果は受ける ===")
{
    // Lv1（コア1個）では相手スピリット効果でネクサスが破壊される
    const s1 = game("f35-lv1", false)
    s1.phase = "main"
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    putSpirit(s1, "p1", ODIN_R, 1) // Lv1
    const p1Nx1 = putNexus(s1, "p1", NEXUS, 0)
    const p2Sp = putSpirit(s1, "p2", NEXUS_BREAKER_SP, 1)
    resolveAction(s1, "p2", p2Sp, { type: "destroy", nexus: "only", count: 1 })
    assert(!s1.players.p1.field.nexuses.some((n) => n.instanceId === p1Nx1.instanceId), "Lv1 ではネクサス保護が働かず相手スピリット効果で破壊される")

    // Lv2 でも相手マジック（バスタースピア）は p1 のネクサスを破壊できる
    const s2 = game("f35-magic", false)
    s2.phase = "main"
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    putSpirit(s2, "p1", ODIN_R, 3) // Lv2
    const p1Nx2 = putNexus(s2, "p1", NEXUS, 0)
    s2.players.p2.hand = [BUSTER_SPEAR]
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p1.field.nexuses.some((n) => n.instanceId === p1Nx2.instanceId), "Lv2 でも相手マジック効果は防がずネクサスが破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part1514）")
