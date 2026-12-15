// smoke パート1465（BS34 u12：F18 extraStepAfterAttackStep・F20 triggered条件組み合わせ・F21 ownBurstActivated受け渡し）
import {
    act,
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    enableSoulCore,
    fireBurstOnEvent,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHIBADOG = "BS34-032" // 側近衆シバドッグ（白・スピリット・コスト2）
const YUKIGURE = "BS34-038" // 機巧武者ユキグレ（白・スピリット・コスト6）
const TEMPLE = "BS34-065" // 燃える梵能寺テンプル（白・ネクサス・コスト3）
const SENRYU = "BS33-X04" // 戦国六武将センリュウカク（白・アルティメット・コスト8）
const COCYTUS = "BS02-022" // 魔界侯爵コキュートス（紫・スピリット・リフレッシュ時効果）
const U_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const KIDO_SP = "BS32-043" // 戦国姫 葛葉（黄・スピリット・起導全色）
const WHITE_SB = "BS33-CP01" // 氷の覇王ミブロック・バラガン（白・Sバースト：自分のライフ減少後）
const RED_SB = "BS32-007" // 武者竜リンドウ（赤・Sバースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIBADOG).name === "側近衆シバドッグ" && getCard(SHIBADOG).type === "spirit", "SHIBADOG確認")
    assert(getCard(YUKIGURE).name === "機巧武者ユキグレ" && getCard(YUKIGURE).type === "spirit", "YUKIGURE確認")
    assert(getCard(TEMPLE).name === "燃える梵能寺テンプル" && getCard(TEMPLE).type === "nexus", "TEMPLE確認")
    assert(getCard(SENRYU).name === "戦国六武将センリュウカク" && getCard(SENRYU).type === "ultimate", "SENRYU確認")
    assert(getCard(COCYTUS).name === "魔界侯爵コキュートス" && getCard(COCYTUS).type === "spirit", "COCYTUS確認")
    assert(getCard(U_DRAG).name === "アルティメット・ドラグサウルス" && getCard(U_DRAG).type === "ultimate", "U_DRAG確認")
    assert(getCard(KIDO_SP).name === "戦国姫 葛葉" && getCard(KIDO_SP).type === "spirit", "KIDO_SP確認")
    assert(getCard(WHITE_SB).name === "氷の覇王ミブロック・バラガン" && getCard(WHITE_SB).colors.includes("white"), "WHITE_SB確認")
    assert(getCard(RED_SB).name === "武者竜リンドウ" && getCard(RED_SB).colors.includes("red"), "RED_SB確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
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

function toAttackPhase(s: GameState): void {
    const err = act(s, s.turnPlayer, { type: "nextPhase" })
    assert(err === null, `アタックステップ移行成功 (${err ?? "ok"})`)
}

function passBattleFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. F18（BS34-032-2）：動く場面（Lv2＋自場センリュウカクで追加リフレッシュ＆リフレッシュ時効果＆ターン1回なし） ===")
{
    const s = game("p1465-f18-ok")
    putSpirit(s, "p1", SHIBADOG, 2) // Lv2
    putUltimate(s, "p1", SENRYU, 1)
    const cocytus = putSpirit(s, "p1", COCYTUS, 1)
    cocytus.isRested = true
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターン終了が通る")
    assert(!cocytus.isRested, "追加リフレッシュステップで疲労した自分のスピリットが回復する")
    assert(oppSp.cores === 1 && s.log.some((l) => l.includes("魔界侯爵コキュートス")), "追加リフレッシュステップでリフレッシュ時効果も発揮する")
    assert(s.turnPlayer === "p2", "追加リフレッシュ後に相手ターンへ移る")

    // ターン1回制限が無い：extraStepAfterAttackUsed が立っていても（別効果使用後・追加アタックステップ後）再発揮する
    const s2 = game("p1465-f18-noturnlimit")
    putSpirit(s2, "p1", SHIBADOG, 2)
    putUltimate(s2, "p1", SENRYU, 1)
    const sp2 = putSpirit(s2, "p1", VANILLA, 1)
    sp2.isRested = true
    s2.extraStepAfterAttackUsed = true
    toAttackPhase(s2)
    assert(act(s2, "p1", { type: "endTurn" }) === null, "ターン終了が通る")
    assert(!sp2.isRested, "noTurnLimit のため extraStepAfterAttackUsed が立っていてもリフレッシュステップを行う")
}

console.log("=== 2. F18（BS34-032-2）：動かない場面（相手場のみ・Lv1・相手ターン） ===")
{
    // センリュウカクが相手場のみ
    const s1 = game("p1465-f18-opp-only")
    putSpirit(s1, "p1", SHIBADOG, 2)
    putUltimate(s1, "p2", SENRYU, 1)
    const sp1 = putSpirit(s1, "p1", VANILLA, 1)
    sp1.isRested = true
    toAttackPhase(s1)
    act(s1, "p1", { type: "endTurn" })
    assert(sp1.isRested, "センリュウカクが相手場のみではリフレッシュステップを行わない")

    // Lv1
    const s2 = game("p1465-f18-lv1")
    putSpirit(s2, "p1", SHIBADOG, 1)
    putUltimate(s2, "p1", SENRYU, 1)
    const sp2 = putSpirit(s2, "p1", VANILLA, 1)
    sp2.isRested = true
    toAttackPhase(s2)
    act(s2, "p1", { type: "endTurn" })
    assert(sp2.isRested, "BS34-032 が Lv1 ではリフレッシュステップを行わない")

    // 相手のアタックステップ終了後
    const s3 = game("p1465-f18-opp-turn")
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    putSpirit(s3, "p1", SHIBADOG, 2)
    putUltimate(s3, "p1", SENRYU, 1)
    const sp3 = putSpirit(s3, "p1", VANILLA, 1)
    sp3.isRested = true
    toAttackPhase(s3)
    act(s3, "p2", { type: "endTurn" })
    assert(!s3.log.some((l) => l.includes("はリフレッシュステップを行う。")), "相手のアタックステップ終了後には追加リフレッシュを行わない")
}

console.log("=== 3. F20（BS34-038-2）：動く場面（ソウルコアありLv2ブロックで相手アルティメットのみBP破壊→相手ライフ1個を相手トラッシュ） ===")
{
    const s = game("p1465-f20-ok")
    enableSoulCore(s)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const yukigure = putSpirit(s, "p1", YUKIGURE, 2) // Lv2 BP12000
    s.players.p1.soulCore = { zone: "instance", instanceId: yukigure.instanceId }
    yukigure.soulCoreOn = true
    const oppUlt = putUltimate(s, "p2", U_DRAG, 1) // Lv3 BP6000
    toAttackPhase(s)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    assert(act(s, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "相手アルティメットがアタック")
    passBattleFlash(s)
    assert(act(s, "p1", { type: "block", instanceId: yukigure.instanceId }) === null, "ユキグレがブロック")
    passBattleFlash(s)
    assert(s.players.p2.field.ultimates.length === 0, "相手アルティメットがBP比較で破壊された")
    assert(s.players.p2.life === lifeBefore - 1, "相手のライフが1個減る")
    assert(s.players.p2.trashCores === trashBefore + 1, "減ったライフのコアが相手のトラッシュに置かれる")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 4. F20（BS34-038-2）：動かない場面（ソウルコアなし・アタック側勝利） ===")
{
    // ソウルコアなし
    const s1 = game("p1465-f20-no-sc")
    enableSoulCore(s1)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    const yukigure1 = putSpirit(s1, "p1", YUKIGURE, 2)
    const oppUlt1 = putUltimate(s1, "p2", U_DRAG, 1)
    toAttackPhase(s1)
    const lifeBefore1 = s1.players.p2.life
    assert(act(s1, "p2", { type: "attack", instanceId: oppUlt1.instanceId }) === null, "アタック")
    passBattleFlash(s1)
    assert(act(s1, "p1", { type: "block", instanceId: yukigure1.instanceId }) === null, "ブロック")
    passBattleFlash(s1)
    assert(s1.players.p2.field.ultimates.length === 0, "相手アルティメットは破壊される")
    assert(s1.players.p2.life === lifeBefore1, "ソウルコアが置かれていないとライフは減らない")

    // アタック側で勝利（ブロック時限定）
    const s2 = game("p1465-f20-attack-win")
    enableSoulCore(s2)
    const yukigure2 = putSpirit(s2, "p1", YUKIGURE, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: yukigure2.instanceId }
    yukigure2.soulCoreOn = true
    const oppUlt2 = putUltimate(s2, "p2", U_DRAG, 1)
    toAttackPhase(s2)
    const lifeBefore2 = s2.players.p2.life
    assert(act(s2, "p1", { type: "attack", instanceId: yukigure2.instanceId }) === null, "アタック")
    passBattleFlash(s2)
    assert(act(s2, "p2", { type: "block", instanceId: oppUlt2.instanceId }) === null, "ブロック")
    passBattleFlash(s2)
    assert(s2.players.p2.field.ultimates.length === 0, "相手アルティメットは破壊される")
    assert(s2.players.p2.life === lifeBefore2, "アタック時の勝利ではライフは減らない")
}

console.log("=== 5. F21（BS34-065-1）：動く場面（自分スピリットの起導で白Sバースト→2体バウンス、非白→1体バウンス） ===")
{
    // 白Sバースト → 2体バウンス
    const s1 = game("p1465-f21-white")
    enableSoulCore(s1)
    putNexus(s1, "p1", TEMPLE, 0)
    const kido1 = putSpirit(s1, "p1", KIDO_SP, 2)
    s1.players.p1.soulCore = { zone: "instance", instanceId: kido1.instanceId }
    kido1.soulCoreOn = true
    s1.players.p1.burst = WHITE_SB
    s1.players.p1.burstSet = true
    putSpirit(s1, "p2", VANILLA, 1)
    putUltimate(s1, "p2", U_DRAG, 1)
    toAttackPhase(s1)
    assert(act(s1, "p1", { type: "attack", instanceId: kido1.instanceId }) === null, "起導スピリットがアタック")
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.field.ultimates.length === 0, "白Sバースト起導後は相手スピリット・アルティメット2体が手札に戻る")
    assert(s1.players.p2.hand.includes(VANILLA) && s1.players.p2.hand.includes(U_DRAG), "戻った2体が相手手札にある")
    assert(assertSoulCoreConsistent(s1) === null, "ソウルコア整合性OK")

    // 非白（赤）Sバーストで相手アルティメット2体（赤バーストのBP5000以下破壊に当たらない）→ 1体だけ戻る
    const s2 = game("p1465-f21-red-one-only")
    enableSoulCore(s2)
    putNexus(s2, "p1", TEMPLE, 0)
    const kido2 = putSpirit(s2, "p1", KIDO_SP, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: kido2.instanceId }
    kido2.soulCoreOn = true
    s2.players.p1.burst = RED_SB
    s2.players.p1.burstSet = true
    putUltimate(s2, "p2", U_DRAG, 1)
    putUltimate(s2, "p2", U_DRAG, 1)
    toAttackPhase(s2)
    assert(act(s2, "p1", { type: "attack", instanceId: kido2.instanceId }) === null, "起導スピリットがアタック")
    assert(s2.players.p2.field.ultimates.length === 1, "赤Sバースト起導後は2体のうち1体だけが手札に戻る")
    assert(s2.players.p2.hand.filter((id) => id === U_DRAG).length === 1, "相手手札に戻ったアルティメットは1体だけ")
    assert(assertSoulCoreConsistent(s2) === null, "ソウルコア整合性OK")
}

console.log("=== 6. F21（BS34-065-1）：動かない場面（通常条件バースト） ===")
{
    const s2 = game("p1465-f21-normal-burst")
    enableSoulCore(s2)
    putNexus(s2, "p1", TEMPLE, 0)
    s2.players.p1.burst = WHITE_SB
    s2.players.p1.burstSet = true
    putSpirit(s2, "p2", VANILLA, 1)
    putUltimate(s2, "p2", U_DRAG, 1)
    fireBurstOnEvent(s2, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.ultimates.length === 1, "通常条件のバースト発動ではBS34-065-e1は発揮せず相手は場に残る")
}

console.log("=== 7. 既存器（BS34-032-e1 召喚条件無視・BS34-038-e1 影武者） ===")
{
    // BS34-032-e1：ライフ5でもソウルコアを召喚コストに含めてセンリュウカクを召喚できる
    const s1 = game("p1465-e1-summon-ignore")
    enableSoulCore(s1)
    putSpirit(s1, "p1", SHIBADOG, 1)
    s1.players.p1.hand = [SENRYU]
    assert(act(s1, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true }) === null, "ソウルコアを支払ってセンリュウカクを召喚できる")
    assert(s1.players.p1.field.ultimates.some((u) => u.cardId === SENRYU), "センリュウカクが場に出た")
    assert(assertSoulCoreConsistent(s1) === null, "ソウルコア整合性OK")

    // BS34-038-e1：【影武者】ソウルコア持ち自スピリットが相手効果の対象になるとき召喚して対象を付け替える
    const s2 = game("p1465-e1-kagemusha", true)
    enableSoulCore(s2)
    const guarded = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.soulCore = { zone: "instance", instanceId: guarded.instanceId }
    guarded.soulCoreOn = true
    s2.players.p1.hand = [YUKIGURE]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, guarded.instanceId, ["red"], "magic")
    const kOpt = s2.pendingChoice?.options?.find((o) => o.includes("機巧武者ユキグレ"))
    assert(kOpt !== undefined, "影武者の召喚確認が出る")
    if (kOpt !== undefined) act(s2, "p1", { type: "resolveChoice", option: kOpt })
    if (s2.pendingChoice?.effectCostPay) {
        const payOpt = s2.pendingChoice.options?.[0]
        if (payOpt !== undefined) act(s2, "p1", { type: "resolveChoice", option: payOpt })
    }
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === guarded.instanceId), "元のソウルコア持ちスピリットは破壊されず残る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === YUKIGURE), "影武者でユキグレが召喚され、BP6000のためBP5000以下破壊が空振りして場に残る")
    assert(assertSoulCoreConsistent(s2) === null, "ソウルコア整合性OK")
}

console.log("すべてのチェックに合格しました 🎉（part1465）")
