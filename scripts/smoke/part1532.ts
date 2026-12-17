// smoke パート1527（BSC20_24 u30：F41・F42 extraStepAfterAttackStep 拡張＋u30 カード確認）
import {
    act,
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    enableSoulCore,
    fireSummonTrigger,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const MUDUNYA = "BSC23-023" // ［戦国六姫］ムドゥーニャ（黄・コスト8）
const JEANNE = "BSC23-024" // ジャンヌ・ドラニエス（黄・コスト6・F41）
const JEANNE_X = "BSC23-025" // ［断罪の歌姫］ジャンヌ・ドラニエス（黄・コスト10・F42）
const SEFI = "BSC23-026" // ［ふわふわ小姫］セフィ・アリエス（黄・コスト4）
const DIA = "BSC23-027" // ［妖しき黒姫］ダイヤ・ルーン（黄・コスト5）
const MUU = "BSC23-028" // ムゥ（黄・コスト1）
const MUU_IDOL = "BSC23-029" // ［一番星アイドル］ムゥ（黄・コスト3）
const SONG = "BSC18-042" // ヒーリングメロディ（【歌】マジック）
const NON_SONG = "BS19-099" // フレイムフィールド（【歌】でないマジック）
const COCYTUS = "BS02-022" // 魔界侯爵コキュートス（『自分のリフレッシュステップ』コア除去）
const VANILLA = "BS01-002" // ロクケラトプス（BP1000・バニラ）
const BIG_SP = "BS01-031" // デス・ハーデス（BP4000・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MUDUNYA).name === "［戦国六姫］ムドゥーニャ" && getCard(MUDUNYA).colors.includes("yellow"), "BSC23-023 確認")
    assert(getCard(JEANNE).name === "ジャンヌ・ドラニエス" && getCard(JEANNE).colors.includes("yellow"), "BSC23-024 確認")
    assert(getCard(JEANNE_X).name === "［断罪の歌姫］ジャンヌ・ドラニエス" && getCard(JEANNE_X).colors.includes("yellow"), "BSC23-025 確認")
    assert(getCard(SEFI).name === "［ふわふわ小姫］セフィ・アリエス" && getCard(SEFI).colors.includes("yellow"), "BSC23-026 確認")
    assert(getCard(DIA).name === "［妖しき黒姫］ダイヤ・ルーン", "BSC23-027 確認")
    assert(getCard(MUU).name === "ムゥ", "BSC23-028 確認")
    assert(getCard(MUU_IDOL).name === "［一番星アイドル］ムゥ", "BSC23-029 確認")
    assert(getCard(SONG).type === "magic" && getCard(SONG).typeTags?.includes("歌") === true, "SONG は【歌】マジック")
    assert(getCard(NON_SONG).type === "magic" && getCard(NON_SONG).typeTags === undefined, "NON_SONG は【歌】でないマジック")
    assert(getCard(COCYTUS).name === "魔界侯爵コキュートス", "COCYTUS 確認")
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (soul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSongs(s: GameState, pid: PlayerId, count: number, cardId = SONG): void {
    for (let i = 0; i < count; i++) {
        s.players[pid].field.magics.push(createInstance(cardId, s.turn, 0))
    }
}

function toAttackPhase(s: GameState): void {
    const err = act(s, s.turnPlayer, { type: "nextPhase" })
    assert(err === null, `アタックステップ移行成功 (${err ?? "ok"})`)
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. F41（BSC23-024-e2）：動く場面（対話あり・ソウルコアLv3で追加リフレッシュ＆リフレッシュ時効果） ===")
{
    const s = game("p1527-f41-ok", true)
    const jeanne = putSpirit(s, "p1", JEANNE, 3, true) // Lv3・ソウルコアあり
    jeanne.isRested = true
    const cocytus = putSpirit(s, "p1", COCYTUS, 1)
    cocytus.isRested = true
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターン終了が通る")
    assert(s.pendingChoice?.extraStepChoice?.mode === "confirm" && s.pendingChoice.pid === "p1", "任意確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "行う" }) === null, "行うを選べる")
    assert(!jeanne.isRested && !cocytus.isRested, "追加リフレッシュステップで全回復する")
    assert(oppSp.cores === 1 && s.log.some((l) => l.includes("魔界侯爵コキュートス")), "追加リフレッシュステップの効果も発揮する（Q11820）")
    assert(s.turnPlayer === "p2", "追加リフレッシュ後に相手ターンへ移る")
    assert(assertSoulCoreConsistent(s) === null, "F41-ok ソウルコア整合性")
}

console.log("=== 2. F41（BSC23-024-e2）：動かない場面（ソウルコアなし・Lv2・断る→未消費・同名2体目のターン1回） ===")
{
    // ソウルコアなし
    const s1 = game("p1527-f41-nosoul", true)
    const j1 = putSpirit(s1, "p1", JEANNE, 3, false)
    j1.isRested = true
    toAttackPhase(s1)
    act(s1, "p1", { type: "endTurn" })
    assert(!s1.pendingChoice && j1.isRested && s1.turnPlayer === "p2", "ソウルコアなしでは確認も出ず追加リフレッシュしない")

    // Lv2（ソウルコアあり）
    const s2 = game("p1527-f41-lv2", true)
    const j2 = putSpirit(s2, "p1", JEANNE, 2, true)
    j2.isRested = true
    toAttackPhase(s2)
    act(s2, "p1", { type: "endTurn" })
    assert(!s2.pendingChoice && j2.isRested && s2.turnPlayer === "p2", "Lv2では確認も出ず追加リフレッシュしない")

    // 断る→未消費
    const s3 = game("p1527-f41-decline", true)
    const j3 = putSpirit(s3, "p1", JEANNE, 3, true)
    j3.isRested = true
    toAttackPhase(s3)
    act(s3, "p1", { type: "endTurn" })
    assert(s3.pendingChoice?.extraStepChoice?.mode === "confirm", "確認が出る")
    assert(act(s3, "p1", { type: "resolveChoice", option: "行わない" }) === null, "行わないを選べる")
    assert(j3.isRested && s3.turnPlayer === "p2", "断ると追加リフレッシュせず相手ターンへ")
    assert(Object.keys(s3.players.p1.onceByNameUsed ?? {}).length === 0, "断ったらターン1回枠を消費しない")

    // 同ターン同名2体目（追加アタックステップ後）は2回目不可
    const s4 = game("p1527-f41-once", false)
    const j4a = putSpirit(s4, "p1", JEANNE, 3, true)
    const j4b = putSpirit(s4, "p1", JEANNE, 3, false)
    j4a.isRested = true
    j4b.isRested = true
    s4.extraAttackStepPending = true // エンドステップ後にもう1回アタックステップへ戻る
    toAttackPhase(s4)
    act(s4, "p1", { type: "endTurn" })
    assert(!j4a.isRested && s4.phase === "attack" && s4.turnPlayer === "p1", "1回目はリフレッシュし、その後追加アタックステップへ")
    // 2体目にソウルコアを移して再度アタックステップ終了
    delete j4a.soulCoreOn
    j4b.soulCoreOn = true
    s4.players.p1.soulCore = { zone: "instance", instanceId: j4b.instanceId }
    j4b.isRested = true
    act(s4, "p1", { type: "endTurn" })
    assert(j4b.isRested && s4.turnPlayer === "p2", "同じターンに同名2体目でも2回目は行えない")
}

console.log("=== 3. F42（BSC23-025-e2）：動く場面（対話あり・【歌】5枚・リフレッシュ中誘発中断からの再開→追加アタック・相手使用済みでも可） ===")
{
    const s = game("p1527-f42-ok", true)
    const jx = putSpirit(s, "p1", JEANNE_X, 3)
    jx.isRested = true
    const cocytus = putSpirit(s, "p1", COCYTUS, 1) // リフレッシュステップで相手スピリット2体から選択待ちを起こす
    cocytus.isRested = true
    placeSongs(s, "p1", 5)
    const opp1 = putSpirit(s, "p2", VANILLA, 2)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    // 相手がすでに同名を使っていても自分は使える（Q11824）
    s.players.p2.usedOncePerGameNames = [getCard(JEANNE_X).name]
    toAttackPhase(s)
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターン終了が通る")
    assert(s.pendingChoice?.extraStepChoice?.mode === "confirm", "F42 の任意確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "行う" }) === null, "行うを選ぶ")
    // 追加リフレッシュステップで回復し、コキュートスの対象選択で中断しているはず
    assert(!jx.isRested, "追加リフレッシュステップで回復した")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "リフレッシュ中誘発で選択待ちに中断する")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId }) === null, "対象選択に答えて再開できる")
    assert(opp1.cores === 1 && opp2.cores === 2, "リフレッシュ時効果が解決した")
    assert(s.phase === "attack" && s.turnPlayer === "p1", "リフレッシュ後に追加アタックステップへ移行した")
    // 追加アタックステップでもう1回アタックしてライフを減らす
    const lifeBefore = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: jx.instanceId }) === null, "追加アタックステップでアタックできる")
    passFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "ブロックしない")
    assert(s.players.p2.life === lifeBefore - 1, "ライフを減らせた")
    assert((s.players.p1.usedOncePerGameNames ?? []).includes(getCard(JEANNE_X).name), "ゲーム中1回が記録された")
    // 追加アタックステップ終了後は通常のエンドステップ→相手ターンへ
    assert(act(s, "p1", { type: "endTurn" }) === null, "追加アタック終了")
    assert(s.turnPlayer === "p2", "追加アタック後は通常のエンドステップを経て相手ターンへ")
}

console.log("=== 4. F42（BSC23-025-e2）：動かない場面（【歌】4枚・Lv2・断る→未消費・ゲーム中2回目不可） ===")
{
    // 【歌】4枚＋歌でないマジック1枚
    const s1 = game("p1527-f42-4songs", true)
    const jx1 = putSpirit(s1, "p1", JEANNE_X, 3)
    jx1.isRested = true
    placeSongs(s1, "p1", 4, SONG)
    placeSongs(s1, "p1", 1, NON_SONG)
    toAttackPhase(s1)
    act(s1, "p1", { type: "endTurn" })
    assert(!s1.pendingChoice && jx1.isRested && s1.turnPlayer === "p2", "【歌】4枚では発動しない")

    // Lv2
    const s2 = game("p1527-f42-lv2", true)
    const jx2 = putSpirit(s2, "p1", JEANNE_X, 2)
    jx2.isRested = true
    placeSongs(s2, "p1", 5)
    toAttackPhase(s2)
    act(s2, "p1", { type: "endTurn" })
    assert(!s2.pendingChoice && jx2.isRested && s2.turnPlayer === "p2", "Lv2では発動しない")

    // 断る→未消費
    const s3 = game("p1527-f42-decline", true)
    const jx3 = putSpirit(s3, "p1", JEANNE_X, 3)
    jx3.isRested = true
    placeSongs(s3, "p1", 5)
    toAttackPhase(s3)
    act(s3, "p1", { type: "endTurn" })
    assert(s3.pendingChoice?.extraStepChoice?.mode === "confirm", "確認が出る")
    assert(act(s3, "p1", { type: "resolveChoice", option: "行わない" }) === null, "行わないを選ぶ")
    assert(jx3.isRested && s3.turnPlayer === "p2", "断ると追加ステップを行わない")
    assert(!(s3.players.p1.usedOncePerGameNames ?? []).includes(getCard(JEANNE_X).name), "断ったらゲーム中1回を消費しない")

    // 同ゲーム同名2体目・次ターンでも2回目は不可（Q11823）
    const s4 = game("p1527-f42-oncegame", true)
    const jx4 = putSpirit(s4, "p1", JEANNE_X, 3)
    jx4.isRested = true
    placeSongs(s4, "p1", 5)
    s4.players.p1.usedOncePerGameNames = [getCard(JEANNE_X).name]
    toAttackPhase(s4)
    act(s4, "p1", { type: "endTurn" })
    assert(!s4.pendingChoice && jx4.isRested && s4.turnPlayer === "p2", "使用済みなら同名別個体でも2回目は行えない")
}

console.log("=== 5. F41＋F42 同時存在：解決順選択・1つ断ってもう1つ・024後025・025後024 ===")
{
    // パターンA：両方ある→024を選んで断る→025が聞かれる→025を行う→追加アタック終了後に未消費の024がまた聞かれる
    const sA = game("p1527-both-a", true)
    const j = putSpirit(sA, "p1", JEANNE, 3, true)
    const jx = putSpirit(sA, "p1", JEANNE_X, 3)
    j.isRested = true
    jx.isRested = true
    placeSongs(sA, "p1", 5)
    toAttackPhase(sA)
    assert(act(sA, "p1", { type: "endTurn" }) === null, "ターン終了")
    assert(sA.pendingChoice?.extraStepChoice?.mode === "pickOrder", "両方使えるので解決順選択が出る")
    const opt024 = (sA.pendingChoice?.options ?? []).find((o) => o.startsWith("ジャンヌ・ドラニエス："))
    assert(opt024 !== undefined, "024 が候補にある")
    assert(act(sA, "p1", { type: "resolveChoice", option: opt024! }) === null, "024 を先に選ぶ")
    assert(sA.pendingChoice?.extraStepChoice?.mode === "confirm", "024 の確認が出る")
    assert(act(sA, "p1", { type: "resolveChoice", option: "行わない" }) === null, "024 を断る")
    assert(sA.pendingChoice?.extraStepChoice?.mode === "confirm" && sA.pendingChoice.prompt.includes("断罪の歌姫"), "024を断っても025が聞かれる")
    assert(act(sA, "p1", { type: "resolveChoice", option: "行う" }) === null, "025 を行う")
    assert(sA.phase === "attack" && sA.turnPlayer === "p1" && !j.isRested, "追加リフレッシュ→追加アタックステップへ")
    // 追加アタック終了後、未消費の024がもう一度聞かれる
    j.isRested = true
    assert(act(sA, "p1", { type: "endTurn" }) === null, "追加アタック終了")
    assert(sA.pendingChoice?.extraStepChoice?.mode === "confirm" && sA.pendingChoice.prompt.startsWith("ジャンヌ・ドラニエス："), "追加アタック後に未消費の024が聞かれる")
    assert(act(sA, "p1", { type: "resolveChoice", option: "行う" }) === null, "024 を行う")
    assert(!j.isRested && sA.turnPlayer === "p2", "024 の追加リフレッシュ後に相手ターンへ")

    // パターンB：024を行ってリフレッシュしたあと、同じアタックステップ終了後に戻って025が聞かれる
    const sB = game("p1527-both-b", true)
    const jb = putSpirit(sB, "p1", JEANNE, 3, true)
    const jxb = putSpirit(sB, "p1", JEANNE_X, 3)
    jb.isRested = true
    jxb.isRested = true
    placeSongs(sB, "p1", 5)
    toAttackPhase(sB)
    act(sB, "p1", { type: "endTurn" })
    const opt024b = (sB.pendingChoice?.options ?? []).find((o) => o.startsWith("ジャンヌ・ドラニエス："))!
    act(sB, "p1", { type: "resolveChoice", option: opt024b })
    act(sB, "p1", { type: "resolveChoice", option: "行う" })
    assert(!jb.isRested && !jxb.isRested, "024 で追加リフレッシュ完了")
    assert(sB.pendingChoice?.extraStepChoice?.mode === "confirm" && sB.pendingChoice.prompt.includes("断罪の歌姫"), "024 実行後も同じステップ終了後に戻って 025 が聞かれる")
    act(sB, "p1", { type: "resolveChoice", option: "行う" })
    assert(sB.phase === "attack" && sB.turnPlayer === "p1", "025 で追加アタックステップへ")
}

console.log("=== 6. 部品なしカードの確認（23-023-2 ボイド送り＋ソウルコア除外／23-026-2 破壊待機中の自身数え） ===")
{
    // 23-023-2：summonedBy:"BSC23-022" で【歌】2枚→相手スピリットからコア2個ボイド送り（ソウルコアのみ相手からは取れず、通常コア2個が0になり消滅）
    const s1 = game("p1527-023", false)
    placeSongs(s1, "p1", 2)
    const oppNormal = putSpirit(s1, "p2", VANILLA, 2, false)
    const oppSoulOnly = putSpirit(s1, "p2", VANILLA, 1, true)
    const mudunya = createInstance(MUDUNYA, s1.turn, 1)
    mudunya.summonedBy = "BSC23-022"
    s1.players.p1.field.spirits.push(mudunya)
    refreshLevelAsOverrides(s1)
    fireSummonTrigger(s1, "p1", mudunya)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === oppNormal.instanceId), "通常コア2個がボイドに置かれて消滅した（Q11819）")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === oppSoulOnly.instanceId) && oppSoulOnly.cores === 1, "ソウルコアのみの個体からはボイドに置かれない")
    assert(assertSoulCoreConsistent(s1) === null, "023-void ソウルコア整合性")

    // 通常召喚では発揮しない
    const s1b = game("p1527-023-normal", false)
    placeSongs(s1b, "p1", 2)
    const oppN = putSpirit(s1b, "p2", VANILLA, 2, false)
    const mNormal = putSpirit(s1b, "p1", MUDUNYA, 1)
    mNormal.summonedBy = "summon"
    fireSummonTrigger(s1b, "p1", mNormal)
    assert(oppN.cores === 2, "通常召喚では 23-023-2 は発揮しない")

    // 23-026-2：相手ターンにセフィ自身が相手スピリットとのBP比較で破壊されたとき、破壊待機中の自身を1体と数えて相手スピリット1体を手札に戻す（Q11825）
    const s2 = game("p1527-026", false)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    const sefi = putSpirit(s2, "p1", SEFI, 1) // Lv1 BP3000
    const oppAtk = putSpirit(s2, "p2", BIG_SP, 1) // BP4000
    const oppOther = putSpirit(s2, "p2", VANILLA, 1)
    toAttackPhase(s2)
    assert(act(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手がアタック")
    passFlash(s2)
    assert(act(s2, "p1", { type: "block", instanceId: sefi.instanceId }) === null, "セフィでブロック")
    passFlash(s2)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === sefi.instanceId), "セフィはBP負けで破壊された")
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.hand.length >= 1, "破壊待機中の自身を数えて相手スピリット1体を手札に戻した（Q11825）")
    assert(oppOther.instanceId.length > 0, "ダミー参照")

    // 相手アルティメットによる破壊では発揮しない
    const s2u = game("p1527-026-ult", false)
    s2u.turnPlayer = "p2"
    s2u.priorityPlayer = "p2"
    const sefiU = putSpirit(s2u, "p1", SEFI, 1)
    const oppUlt = putUltimate(s2u, "p2", ULT, 1) // Lv3（BP6000）
    const oppSpStay = putSpirit(s2u, "p2", VANILLA, 1)
    toAttackPhase(s2u)
    assert(act(s2u, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "相手アルティメットがアタック")
    passFlash(s2u)
    assert(act(s2u, "p1", { type: "block", instanceId: sefiU.instanceId }) === null, "セフィでブロック")
    passFlash(s2u)
    assert(!s2u.players.p1.field.spirits.some((x) => x.instanceId === sefiU.instanceId), "セフィはアルティメットとのBP負けで破壊された")
    assert(s2u.players.p2.field.spirits.some((x) => x.instanceId === oppSpStay.instanceId), "相手アルティメットに破壊されたときは発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1532）")
