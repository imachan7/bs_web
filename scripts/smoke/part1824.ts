// smoke パート1824（BSC25 u05：F9 blockExhaustSpiritCandidates／F10 combineOwnBrave imajinEmptySlotOnly＋refresh lastTarget／F11 cantUseMagicForPid colors:"paid"／全8枚15エントリ発火）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { canBlock } from "../../shared/block"
import { IMAJIN_SLOT_LEFT } from "../../shared/rules"
import { magicColorBanned } from "../../shared/rules/constraints"
import { handUseDenialKey } from "../../shared/rules/handUsage"

const SOMALI = "BSC25-027" // 疾走猫ソマリリィ（緑・スピリット・コスト5）
const HIGENAGA = "BSC25-029" // 甲蛾忍ヒゲナガ（緑・スピリット・コスト6・殻人）
const NOKOGIRI = "BSC25-030" // 甲蛾忍ノコギリ（緑・スピリット・コスト6・殻人）
const NEXUS = "BSC25-043" // 眠れる風の異魔神（緑・ネクサス・コスト4）
const DOUBLE_SONIC = "BSC25-048" // ダブルソニック（緑・マジック・コスト4）
const ASSEMBLE = "BSC25-049" // アッセンブルウィンド（緑・マジック・コスト5）
const SYLVIUS = "BSC25-X03" // 白凰孔雀シルヴィアス（緑・スピリット・コスト6・爪鳥）
const KAZEMAJIN = "BSC25-X05" // 風魔神（緑・異魔神ブレイヴ・コスト5）

const DINO_MAJIN = "BSC25-033" // 恐竜魔神（赤・異魔神ブレイヴ・コスト6・左右コスト4以上）
const RED1 = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const GREEN2 = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2）
const WHITE3 = "BS01-081" // 銀燐竜ニーズホッグ（白・スピリット・コスト3）
const SUPER_ARMOR_G = "BS26-026" // 運命姫神スクルド（白・スピリット・コスト4・超装甲：緑/白）
const RED_MAGIC = "BS01-118" // フレイムテンペスト系赤フラッシュマジック（赤・フラッシュ）
const GREEN_MAGIC = "BS01-136" // ギャザーフォース（緑・フラッシュ）
const WHITE_MAGIC = "BS01-144" // サイレントウォール（白・フラッシュ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SOMALI).name === "疾走猫ソマリリィ" && getCard(SOMALI).cost === 5, "BSC25-027 は疾走猫ソマリリィ")
    assert(getCard(HIGENAGA).name === "甲蛾忍ヒゲナガ" && getCard(HIGENAGA).cost === 6, "BSC25-029 は甲蛾忍ヒゲナガ")
    assert(getCard(NOKOGIRI).name === "甲蛾忍ノコギリ" && getCard(NOKOGIRI).cost === 6, "BSC25-030 は甲蛾忍ノコギリ")
    assert(getCard(NEXUS).name === "眠れる風の異魔神" && getCard(NEXUS).type === "nexus", "BSC25-043 は眠れる風の異魔神")
    assert(getCard(DOUBLE_SONIC).name === "ダブルソニック" && getCard(DOUBLE_SONIC).type === "magic", "BSC25-048 はダブルソニック")
    assert(getCard(ASSEMBLE).name === "アッセンブルウィンド" && getCard(ASSEMBLE).type === "magic", "BSC25-049 はアッセンブルウィンド")
    assert(getCard(SYLVIUS).name === "白凰孔雀シルヴィアス" && getCard(SYLVIUS).cost === 6, "BSC25-X03 は白凰孔雀シルヴィアス")
    assert(getCard(KAZEMAJIN).name === "風魔神" && getCard(KAZEMAJIN).type === "brave", "BSC25-X05 は風魔神")
    assert(getCard(SUPER_ARMOR_G).name === "運命姫神スクルド" && getCard(SUPER_ARMOR_G).cost === 4, "BS26-026 は超装甲：緑/白")
    assert(getCard(RED1).colors.includes("red") && getCard(RED1).cost === 1, "BS01-002 は赤コスト1")
    assert(getCard(WHITE3).colors.includes("white") && getCard(WHITE3).cost === 3, "BS01-081 は白コスト3")
    assert(getCard(RED_MAGIC).colors.includes("red") && getCard(WHITE_MAGIC).colors.includes("white") && getCard(GREEN_MAGIC).colors.includes("green"), "確認用マジック3色")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => RED1)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttack(s: GameState): void {
    const err = handleAction(s, s.turnPlayer, { type: "nextPhase" })
    assert(err === null && s.phase === "attack", `アタックステップへ移行: ${err ?? s.phase}`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass 失敗: ${err ?? ""}`)
        if (err !== null) break
    }
}

console.log("=== 1. F9（BSC25-030-e1）：blockExhaustSpirit の発生源つき耐性判定と画面共有 canBlock ===")
{
    // 動く：回復スピリット2体（耐性なし）なら1体を疲労させてブロックできる
    const s = game("f9-ok")
    const atk = put(s, "p1", NOKOGIRI, 1)
    const b1 = put(s, "p2", RED1, 1)
    const b2 = put(s, "p2", GREEN2, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ノコギリでアタック")
    closeFlash(s)
    assert(canBlock(s, "p2", b1, "p1", atk) === null, "画面共有 canBlock はブロック可を返す")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体疲労させてブロック成功")
    assert(b2.isRested === true, "もう1体がブロックコストで疲労した")
}
{
    // 動く（Q11954）：ブロックする側が【超装甲：緑】でも、もう1体の耐性なし回復スピリットを疲労させてブロックできる
    const s = game("f9-q11954")
    const atk = put(s, "p1", NOKOGIRI, 1)
    const armored = put(s, "p2", SUPER_ARMOR_G, 1)
    const plain = put(s, "p2", RED1, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ノコギリでアタック")
    closeFlash(s)
    assert(canBlock(s, "p2", armored, "p1", atk) === null, "超装甲持ちでも他に疲労候補がいれば canBlock は null")
    assert(handleAction(s, "p2", { type: "block", instanceId: armored.instanceId }) === null, "耐性なしを疲労させてブロック成功")
    assert(plain.isRested === true, "耐性なしのスピリットが疲労した")
}
{
    // 動かない（Q11955）：相手スピリットがすべて【超装甲：緑】なら疲労コストに選べずブロック不可（canBlock も不可）
    const s = game("f9-q11955")
    const atk = put(s, "p1", NOKOGIRI, 1)
    const a1 = put(s, "p2", SUPER_ARMOR_G, 1)
    put(s, "p2", SUPER_ARMOR_G, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ノコギリでアタック")
    closeFlash(s)
    assert(canBlock(s, "p2", a1, "p1", atk) !== null, "全員超装甲：緑のとき canBlock（画面ハイライト）も不可を返す")
    const err = handleAction(s, "p2", { type: "block", instanceId: a1.instanceId })
    assert(err !== null, `全員超装甲：緑のとき validateBlock も拒否する: ${err ?? "null"}`)
}
{
    // 動かない：回復スピリットが1体だけならブロック不可（canBlock も不可）
    const s = game("f9-single")
    const atk = put(s, "p1", NOKOGIRI, 1)
    const solo = put(s, "p2", RED1, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ノコギリでアタック")
    closeFlash(s)
    assert(canBlock(s, "p2", solo, "p1", atk) !== null, "回復1体だけのとき canBlock も不可を返す")
    assert(handleAction(s, "p2", { type: "block", instanceId: solo.instanceId }) !== null, "回復1体だけのとき validateBlock も拒否")
}

console.log("=== 2. F10（BSC25-049-e1）：combineOwnBrave 異魔神空き枠合体＋ホスト回復 ===")
{
    // 動く（Q26173）：右合体済み異魔神に、既存ホストを分離せず空き左枠へ未合体疲労スピリットを合体して回復する
    const s = game("f10-empty-slot")
    const hostR = put(s, "p1", HIGENAGA, 1)
    const hostL = put(s, "p1", NOKOGIRI, 1)
    hostL.isRested = true
    const imajin = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", hostR, imajin, { slot: "right" })
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(ASSEMBLE)
    const idx = s.players.p1.hand.length - 1
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" }) === null, "アッセンブルウィンド使用成功")
    assert((hostR.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "右合体ホストは分離されず維持される")
    assert((hostL.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "left"), "未合体スピリットが空き左枠へ合体した")
    assert(!hostL.isRested, "合体させたホストが回復した")
}
{
    // 動く（対話あり）：スピリット状態の異魔神＋疲労2体＋回復1体で、回復状態のスピリットは候補に出ず疲労2体から選択→左右枠選択→選択したホストだけ回復
    const s = game("f10-interactive", true)
    const spA = put(s, "p1", HIGENAGA, 1)
    const spB = put(s, "p1", NOKOGIRI, 1)
    const spC = put(s, "p1", SYLVIUS, 1) // 回復状態（Q26174 により候補外）
    spA.isRested = true
    spB.isRested = true
    const imajin = put(s, "p1", KAZEMAJIN, 1)
    s.players.p1.hand.push(ASSEMBLE)
    const idx = s.players.p1.hand.length - 1
    const key = handUseDenialKey("hand", idx, { kind: "magic", timing: "flash" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).handUseDenials?.[key] === undefined, "疲労スピリットがいるので画面上も使用可能")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" }) === null, "対話ありアッセンブルウィンド使用")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "合体先ホストの選択待ちが立つ")
    const cands = s.pendingChoice?.candidates ?? []
    assert(
        cands.includes(spA.instanceId) && cands.includes(spB.instanceId) && !cands.includes(spC.instanceId),
        "対話候補は疲労状態の2体だけで回復状態のスピリットは含まれない",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: spB.instanceId }) === null, "ホストに spB を選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "スピリット状態の異魔神なので左右枠の選択待ちが立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: IMAJIN_SLOT_LEFT }) === null, "左合体を選択")
    assert(s.pendingChoice === null, "選択待ちが完了")
    assert((spB.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "left"), "spB に左合体した")
    assert(!spB.isRested && spA.isRested, "合体させた spB だけ回復し spA は疲労のまま")
}
{
    // 動かない（Q26174）：回復状態のスピリットしかいないときは使用できない（画面の光り方も使用不可）
    const s = game("f10-already-refreshed")
    put(s, "p1", HIGENAGA, 1)
    put(s, "p1", KAZEMAJIN, 1)
    s.players.p1.hand.push(ASSEMBLE)
    const idx = s.players.p1.hand.length - 1
    const key = handUseDenialKey("hand", idx, { kind: "magic", timing: "flash" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).handUseDenials?.[key] !== undefined, "回復状態のスピリットしかないので画面上も使用不可")
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err !== null, `回復状態のスピリットしかいないので使用不可: ${err ?? "null"}`)
}
{
    // 動かない（Q26173）：左右両枠が埋まった異魔神しかいないときは分離不可のため使用できない
    const s = game("f10-both-full")
    const hostR = put(s, "p1", HIGENAGA, 1)
    const hostL = put(s, "p1", NOKOGIRI, 1)
    const other = put(s, "p1", SYLVIUS, 1)
    other.isRested = true
    const imajin = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", hostR, imajin, { slot: "right" })
    attachBrave(s, "p1", hostL, imajin, { slot: "left" })
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(ASSEMBLE)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err !== null, `両枠が埋まった異魔神しかいないので使用不可: ${err ?? "null"}`)
}
{
    // 動かない（Q26174）：回復できない効果を受けたスピリットしかいないときは使用できない
    const s = game("f10-cant-refresh")
    const host = put(s, "p1", HIGENAGA, 1)
    host.isRested = true
    put(s, "p1", KAZEMAJIN, 1)
    s.timedEffects.push({
        content: [{ type: "cantRefresh" }],
        target: { kind: "instance", instanceId: host.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    s.players.p1.hand.push(ASSEMBLE)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err !== null, `回復不可のスピリットしかいないので使用不可: ${err ?? "null"}`)
}

console.log("=== 3. F11（BSC25-X05-e2）：破壊した相手スピリットと同色のマジック使用禁止（付与色込み） ===")
{
    // 動く（単色）：赤スピリット（コスト1）を破壊→バトル中赤マジック禁止・緑マジック許可→バトル終了後は赤マジック許可
    const s = game("f11-mono")
    const host = put(s, "p1", HIGENAGA, 1)
    const kaze = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, kaze, { slot: "left" })
    refreshLevelAsOverrides(s)
    const oppRed = put(s, "p2", RED1, 1)
    s.players.p2.hand.push(RED_MAGIC, GREEN_MAGIC)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "風魔神左合体アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRed.instanceId), "コスト4以下の相手赤スピリットを破壊")
    assert(magicColorBanned(s, "p2", ["red"]), "バトル中は相手の赤マジックが禁止")
    assert(!magicColorBanned(s, "p2", ["green"]), "別色の緑マジックは禁止されない")
    const redIdx = s.players.p2.hand.indexOf(RED_MAGIC)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: redIdx, timing: "flash" }) !== null, "フラッシュで赤マジックは拒否される")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバトル終了")
    assert(!magicColorBanned(s, "p2", ["red"]), "バトル終了後は赤マジック禁止が解除される")
}
{
    // 動く（Q20954 付与色込み）：白スピリットに赤を付与→破壊すると赤と白の両方のマジックが使用不可、緑は使用可
    const s = game("f11-q20954")
    const host = put(s, "p1", HIGENAGA, 1)
    const kaze = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, kaze, { slot: "left" })
    refreshLevelAsOverrides(s)
    const oppWhite = put(s, "p2", WHITE3, 1)
    s.timedEffects.push({
        content: [{ type: "color", color: "red" }],
        target: { kind: "instance", instanceId: oppWhite.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    refreshLevelAsOverrides(s)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "風魔神左合体アタック（付与色込み）")
    assert(magicColorBanned(s, "p2", ["red"]) && magicColorBanned(s, "p2", ["white"]), "赤と白の両方のマジックが禁止")
    assert(!magicColorBanned(s, "p2", ["green"]), "緑のマジックは禁止されない")
}
{
    // 動く（対話あり）：コスト4以下が赤と白の2体→選択待ちで白を選ぶと白が破壊され白マジック禁止・赤マジック許可
    const s = game("f11-interactive", true)
    const host = put(s, "p1", SYLVIUS, 1) // 合計2コアでLv1（アタック時誘発は風魔神のみ）
    const kaze = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, kaze, { slot: "left" })
    refreshLevelAsOverrides(s)
    const oppRed = put(s, "p2", RED1, 1)
    const oppWhite = put(s, "p2", WHITE3, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    if (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承諾")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", `破壊する相手スピリットの選択待ち: ${s.pendingChoice?.kind ?? "null"}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppWhite.instanceId }) === null, "白スピリットを選択")
    assert(s.pendingChoice === null, "選択完了")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRed.instanceId), "赤スピリットは場に残る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWhite.instanceId), "白スピリットが破壊された")
    assert(magicColorBanned(s, "p2", ["white"]) && !magicColorBanned(s, "p2", ["red"]), "白マジックのみ禁止される")
}
{
    // 動かない：コスト5以上の相手スピリットしかいないときは発動せずマジック使用可
    const s = game("f11-no-target")
    const host = put(s, "p1", HIGENAGA, 1)
    const kaze = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, kaze, { slot: "left" })
    refreshLevelAsOverrides(s)
    put(s, "p2", HIGENAGA, 1) // コスト6
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "コスト5以上のみ相手にアタック")
    assert(!magicColorBanned(s, "p2", ["green"]), "破壊不発のためマジック禁止は掛からない")
}

console.log("=== 4. 残り全エントリの発火確認（BSC25-027・029・030・043・048・X03・X05） ===")
{
    // BSC25-027-e1（神速）・e2（アタック時）・e3（ブロック時）
    const s = game("u05-027")
    const attacker = put(s, "p1", RED1, 1)
    s.players.p2.hand.push(SOMALI)
    const idx = s.players.p2.hand.length - 1
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1 アタック")
    assert(handleAction(s, "p2", { type: "summon", handIndex: idx, mode: { kind: "soku" }, cores: 1 }) === null, "BSC25-027 を【神速】でフラッシュ召喚")
    const somali = s.players.p2.field.spirits.find((sp) => sp.cardId === SOMALI)!
    assert(somali !== undefined, "ソマリリィが場に出た")
    const ally = put(s, "p2", GREEN2, 1)
    const opp1 = put(s, "p1", RED1, 1)
    const opp2 = put(s, "p1", RED1, 1)
    const opp3 = put(s, "p1", RED1, 1)
    // 疾走猫メインクーは並行単位 u04 のためテスト内で名称付与して e3（ブロック時）を発火確認
    ally.namesAsContinuous = ["疾走猫メインクー"]
    fireTrigger(s, "p2", somali, "onBlock", "blocker")
    assert(opp1.isRested && opp2.isRested && opp3.isRested, "ブロック時効果で相手3体を疲労")

    // e2（アタック時）
    const s2 = game("u05-027-atk")
    const somali2 = put(s2, "p1", SOMALI, 1)
    const ally2 = put(s2, "p1", GREEN2, 1)
    const e1 = put(s2, "p2", RED1, 1)
    const e2 = put(s2, "p2", RED1, 1)
    const e3 = put(s2, "p2", RED1, 1)
    ally2.namesAsContinuous = ["疾走猫メインクー"]
    fireTrigger(s2, "p1", somali2, "onAttack", "attacker")
    assert(e1.isRested && e2.isRested && e3.isRested, "アタック時効果で相手3体を疲労")
}
{
    // BSC25-029-e1（召喚時・ソウルコア支払いで+3コア）・e2（アタック時全回復）＋ BSC25-030-e2（アタック時相手全疲労）
    const s = game("u05-029-030")
    s.players.p1.hand.push(HIGENAGA)
    const idx = s.players.p1.hand.length - 1
    s.players.p1.soulCore = { zone: "reserve" }
    const o1 = put(s, "p2", RED1, 1)
    const o2 = put(s, "p2", RED1, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: idx, cores: 1, paySoulCoreFromReserve: true }) === null, "ヒゲナガをソウルコア込みで召喚（029-e1 発火）")
    const hige = s.players.p1.field.spirits.find((sp) => sp.cardId === HIGENAGA)!
    assert(o1.isRested && o2.isRested && hige.cores === 4, `相手2体疲労＋ボイドから3コア（計4個）: cores=${hige.cores}`)

    // 合体ヒゲナガ＋合体ノコギリで 029-e2 と 030-e2 を発火
    const noko = put(s, "p1", NOKOGIRI, 3) // Lv2
    const other = put(s, "p1", GREEN2, 1)
    other.isRested = true
    const imajin = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", hige, imajin, { slot: "left" })
    attachBrave(s, "p1", noko, imajin, { slot: "right" })
    refreshLevelAsOverrides(s)
    const o3 = put(s, "p2", WHITE3, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: hige.instanceId }) === null, "合体ヒゲナガでアタック（029-e2 発火）")
    assert(!other.isRested && hige.isRested, "ヒゲナガ以外の自分のスピリットが回復")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(handleAction(s, "p1", { type: "attack", instanceId: noko.instanceId }) === null, "合体ノコギリLv2でアタック（030-e2 発火）")
    assert(o3.isRested === true, "相手スピリットが疲労した")
}
{
    // BSC25-043-e1（異魔神召喚で+1コア）・e2（エンドステップLv2で合体スピリット全回復）
    const s = game("u05-043")
    const nx = createInstance(NEXUS, s.turn, 1) // Lv2
    s.players.p1.field.nexuses.push(nx)
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(KAZEMAJIN)
    const resBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "異魔神ブレイヴ召喚（043-e1 発火）")
    // コスト5・軽減1（ネクサス）= 4支払い＋維持1コア＝5減、043-e1 で+1
    assert(s.players.p1.reserve === resBefore - 4, `ボイドから1コア増えた: ${s.players.p1.reserve} vs ${resBefore - 4}`)
    const host = put(s, "p1", HIGENAGA, 1)
    host.isRested = true
    const brave = s.players.p1.field.spirits.find((sp) => sp.cardId === KAZEMAJIN)!
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)
    fireStepTriggers(s, "end")
    assert(!host.isRested, "エンドステップに自分の合体スピリットが回復（043-e2 発火）")
}
{
    // BSC25-048-e1（ダブルソニック：異魔神合体あり／なし）
    const s = game("u05-048")
    const o1 = put(s, "p2", RED1, 1)
    const o2 = put(s, "p2", GREEN2, 1)
    s.players.p1.hand.push(DOUBLE_SONIC)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" }) === null, "ダブルソニック（異魔神合体なし）")
    assert(o1.isRested && o2.isRested, "相手スピリット2体が疲労")
    o1.isRested = false
    o2.isRested = false
    const host = put(s, "p1", HIGENAGA, 1)
    const brave = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)
    s.players.p1.hand.push(DOUBLE_SONIC)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" }) === null, "ダブルソニック（異魔神合体あり）")
    assert(o1.isRested && o2.isRested, "自分が選んで相手スピリット2体を疲労")
}
{
    // BSC25-X03-e1（召喚時6枚オープン→異魔神ブレイヴ召喚→残り破棄）・e2（アタック時3枚オープン→爪鳥手札→残り破棄）
    const s = game("u05-x03")
    s.players.p1.deck = [DINO_MAJIN, RED1, RED1, RED1, RED1, RED1, SYLVIUS, RED1, RED1, RED1]
    s.players.p1.hand.push(SYLVIUS)
    assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 3 }) === null, "シルヴィアスLv2召喚（X03-e1 発火）")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DINO_MAJIN) || s.players.p1.field.combinedBraves.some((b) => b.cardId === DINO_MAJIN), "異魔神ブレイヴを無償召喚")
    const handBefore = s.players.p1.hand.length
    const syl = s.players.p1.field.spirits.find((sp) => sp.cardId === SYLVIUS)!
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: syl.instanceId }) === null, "シルヴィアスLv2アタック（X03-e2 発火）")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand.includes(SYLVIUS), "爪鳥スピリット1枚を手札に加えた")
}
{
    // BSC25-X05-e1（風魔神右合体：スピリット2体でないとブロックできない）
    const s = game("u05-x05-right")
    const host = put(s, "p1", HIGENAGA, 1)
    const kaze = put(s, "p1", KAZEMAJIN, 1)
    attachBrave(s, "p1", host, kaze, { slot: "right" })
    refreshLevelAsOverrides(s)
    const b1 = put(s, "p2", RED1, 1)
    enterAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "風魔神右合体アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) !== null, "スピリット1体のみではブロック不可（X05-e1 発火）")
}

console.log("すべてのチェックに合格しました 🎉（part1824）")
