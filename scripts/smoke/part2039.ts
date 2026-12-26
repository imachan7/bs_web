// smoke パート2039（BS45 前回外した3枚：BS45-RV010・BS45-10thX02・BS45-X07）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../shared/rules/summonGate"

const WHITE_POTION = "BS45-RV010" // ホワイトポーション（白・マジック・コスト4）
const GALE_BIT = "BS45-10thX02" // 究極神皇アルティメット・ゲイル・ビット（緑・アルティメット・コスト5）
const HERMES = "BS45-X07" // 創界神ヘルメス（緑・創界神ネクサス・コスト2）

const ARTEMIS = "BS44-X09" // 創界神アルテミス（白1色・創界神ネクサス・コスト2）
const APOLLON = "BS44-X07" // 創界神アポローン（赤1色・創界神ネクサス・コスト2）
const LOLO6 = "BS44-XX02" // 創界神ロロ（6色・創界神ネクサス・コスト2）
const KENJU_C6 = "BS01-071" // 爆進獣ブランボアー（緑・スピリット・コスト6・剣獣・Lv1 BP5000）
const KENJU_C3 = "BS45-022" // ゴッドシーカー・ジャガ・バルバ（緑・スピリット・コスト3・剣獣）
const KENJU_ULT = "BS45-071" // スノーゴースト・レオパルド（緑・アルティメット・コスト5・剣獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WHITE_POTION).name === "ホワイトポーション" && getCard(WHITE_POTION).type === "magic", "BS45-RV010はホワイトポーション")
    assert(getCard(GALE_BIT).name === "究極神皇アルティメット・ゲイル・ビット" && getCard(GALE_BIT).type === "ultimate", "BS45-10thX02はゲイル・ビット")
    assert(getCard(HERMES).name === "創界神ヘルメス" && getCard(HERMES).type === "nexus", "BS45-X07は創界神ヘルメス")
    assert(getCard(ARTEMIS).name === "創界神アルテミス" && getCard(ARTEMIS).nexusKind === "grandwalker", "BS44-X09は創界神アルテミス")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).nexusKind === "grandwalker", "BS44-X07は創界神アポローン")
    assert(getCard(LOLO6).name === "創界神ロロ" && getCard(LOLO6).colors.length === 6, "BS44-XX02は6色創界神ロロ")
    assert(getCard(KENJU_C6).name === "爆進獣ブランボアー" && getCard(KENJU_C6).cost === 6 && getCard(KENJU_C6).family.includes("剣獣"), "BS01-071はコスト6剣獣スピリット")
    assert(getCard(KENJU_C3).name === "ゴッドシーカー・ジャガ・バルバ" && getCard(KENJU_C3).cost === 3 && getCard(KENJU_C3).family.includes("剣獣"), "BS45-022はコスト3剣獣スピリット")
    assert(getCard(KENJU_ULT).name === "スノーゴースト・レオパルド" && getCard(KENJU_ULT).type === "ultimate" && getCard(KENJU_ULT).family.includes("剣獣"), "BS45-071は剣獣アルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS45-RV010 ホワイトポーション: 回復＋白1色創界神1コアでアンブロッカブル（非対話＆対話中断再開） ===")
{
    // 1a. 非対話：疲労状態の自スピリットを回復し、白1色創界神コア1個ボイド送りでブロックされない
    const s = game("rv010-ok", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    const gw = putGw(s, "p1", ARTEMIS, 2)
    s.players.p1.hand = [WHITE_POTION]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV010-1a: アタック宣言")
    assert(atk.isRested === true, "RV010-1a: アタックで疲労")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `RV010-1a: ホワイトポーション使用成功 (${err})`)
    assert(atk.isRested === false, "RV010-1a: 自スピリットが回復")
    assert(gw.cores === 1, `RV010-1a: 白1色創界神コアが1個ボイドへ (cores=${gw.cores})`)
    assert(s.timedEffects.some((te) => te.target.kind === "instance" && te.target.instanceId === atk.instanceId && te.content.some((c) => c.type === "unblockable")), `RV010-1a: timedEffectsにunblockableが付いている (timed=${JSON.stringify(s.timedEffects)})`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(blkErr !== null, `RV010-1a: 回復させたスピリットはブロックされない (${blkErr})`)
}
{
    // 1b. 対話あり（interactiveTargets: true）：白1色創界神が2つあって選択中断→再開しても lastTargets が引き継がれる
    const s = game("rv010-interactive", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    const gw1 = putGw(s, "p1", ARTEMIS, 2)
    const gw2 = putGw(s, "p1", ARTEMIS, 2)
    s.players.p1.hand = [WHITE_POTION]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `RV010-1b: 使用開始 (${err})`)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "RV010-1b: 「さらに、〜することで」を払うかを聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 白1色創界神2つのうちどれからコアを取るか選択待ちで中断
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, `RV010-1b: 創界神選択待ち (${s.pendingChoice?.kind})`)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: gw2.instanceId })
    assert(s.pendingChoice === null, "RV010-1b: 選択完了")
    assert(atk.isRested === false, "RV010-1b: アタッカー回復")
    assert(gw1.cores === 2 && gw2.cores === 1, `RV010-1b: 選んだgw2から1コア移動 (${gw1.cores}/${gw2.cores})`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(blkErr !== null, "RV010-1b: 中断再開後もアンブロッカブルが付与されている")
}
{
    // 1c. 払わないを選ぶと、回復だけして創界神のコアは減らない（聞かずに払っていた。2026-12-27）
    const s = game("rv010-decline", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const gw = putGw(s, "p1", ARTEMIS, 2)
    s.players.p1.hand = [WHITE_POTION]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV010-1c: 使用開始")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "RV010-1c: 払わない")
    assert(s.pendingChoice === null && !atk.isRested && gw.cores === 2, `RV010-1c: 回復だけして、コアは減らない（${gw.cores}）`)
}
{
    // 1c. 動かない：6色創界神では払えない（回復のみ・ブロック可能）／自アルティメットは回復対象外
    const s = game("rv010-no-white", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const blk = putSpirit(s, "p2", VANILLA, 1)
    const lolo = putGw(s, "p1", LOLO6, 3)
    s.players.p1.hand = [WHITE_POTION]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(atk.isRested === false, "RV010-1c: 回復はする")
    assert(lolo.cores === 3, "RV010-1c: 6色創界神からは払えない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(blkErr === null, `RV010-1c: 払っていないのでブロック可能 (${blkErr})`)

    // アルティメットは回復対象外
    const s2 = game("rv010-ult", false)
    const ult = putUltimate(s2, "p1", KENJU_ULT, 1)
    ult.isRested = true
    putGw(s2, "p1", ARTEMIS, 2)
    s2.players.p1.hand = [WHITE_POTION]
    s2.phase = "attack"
    s2.battle = null
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(ult.isRested === true, "RV010-1c: 自アルティメットは回復対象外")

    // すでに回復状態のスピリットを選んでも「この効果で回復したスピリット」ではないのでアンブロッカブルにならない
    const s3 = game("rv010-already-refreshed", false)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    const blk3 = putSpirit(s3, "p2", VANILLA, 1)
    putGw(s3, "p1", ARTEMIS, 2)
    s3.players.p1.hand = [WHITE_POTION]
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    atk3.isRested = false // 既に回復状態にしておく
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.timedEffects.length === 0, `RV010-1c: 回復していなければアンブロッカブルは付かない (${JSON.stringify(s3.timedEffects)})`)
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk3.instanceId }) === null, "RV010-1c: 既に回復していたスピリットはブロックされる")
}

console.log("=== 2. BS45-10thX02 究極神皇アルティメット・ゲイル・ビット: 召喚条件(grandwalkers)共有判定・フラッシュ召喚・WUトリガー ===")
{
    // 2a. 動かない：緑創界神なし／赤創界神のみでは共有判定 summonDenial が拒否しフラッシュ召喚不可
    const s = game("10thx02-ng", false)
    putGw(s, "p1", APOLLON, 1) // 赤のみ
    s.players.p1.hand = [GALE_BIT]
    assert(summonDenial(s, { pid: "p1", cardId: GALE_BIT, from: "hand", cause: "normal" }) !== null, "10thX02-2a: 赤創界神だけでは共有summonDenialが拒否")
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS45-10thX02-e1" } })
    assert(err !== null, "10thX02-2a: 緑創界神無しではフラッシュ召喚不可")
}
{
    // 2b. 動く：緑創界神ありなら共有判定OK→フラッシュ召喚→ブロック時WUトリガー2ヒットで疲労2体戻し＋ライフ1＋回復
    const s = game("10thx02-block", false)
    putGw(s, "p1", HERMES, 1)
    s.players.p1.hand = [GALE_BIT]
    assert(summonDenial(s, { pid: "p1", cardId: GALE_BIT, from: "hand", cause: "normal" }) === null, "10thX02-2b: 緑創界神ありで共有summonDenial通過")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    const oppRestedUlt = putUltimate(s, "p2", KENJU_ULT, 1)
    oppRestedUlt.isRested = true
    const oppRefreshed = putSpirit(s, "p2", VANILLA, 1) // 回復状態は戻らない
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA] // コスト1 < 5 → 2ヒット確定
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    // p1フラッシュでゲイル・ビット召喚
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS45-10thX02-e1" } })
    assert(sumErr === null, `10thX02-2b: フラッシュ召喚成功 (${sumErr})`)
    const gale = s.players.p1.field.ultimates.find((u) => u.cardId === GALE_BIT)!
    assert(gale !== undefined, "10thX02-2b: 場にゲイル・ビットが出た")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p2.life
    const blkErr = handleAction(s, "p1", { type: "block", instanceId: gale.instanceId })
    assert(blkErr === null, `10thX02-2b: ブロック宣言成功 (${blkErr})`)
    // WUトリガー2ヒット（e3）：疲労していたoppAtkとoppRestedUltが手札へ、回復状態のoppRefreshedは場に残る、相手ライフ-1、自身回復
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRefreshed.instanceId), "10thX02-2b: 回復状態の相手は戻らない")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppRestedUlt.instanceId), "10thX02-2b: 疲労相手アルティメットは手札へ")
    assert(s.players.p2.life === lifeBefore - 1, `10thX02-2b: ダブルヒットで相手ライフ-1 (${lifeBefore} -> ${s.players.p2.life})`)
    assert(gale.isRested === false, "10thX02-2b: ダブルヒットで自身回復")
}
{
    // 2c. アタック時WUトリガー（e2）も発火確認
    const s = game("10thx02-attack", false)
    putGw(s, "p1", HERMES, 1)
    const gale = putUltimate(s, "p1", GALE_BIT, 1)
    const oppRested = putSpirit(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "attack", instanceId: gale.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "10thX02-2c: アタック時WUトリガーで疲労相手を手札戻し")
    assert(s.players.p2.life === lifeBefore - 1, "10thX02-2c: アタック時ダブルヒットで相手ライフ-1")
    assert(gale.isRested === false, "10thX02-2c: アタック時ダブルヒットで自身回復")
}

console.log("=== 3. BS45-X07 創界神ヘルメス: シンボル緑扱い・神技3・神域BP+10000(重複不可)・神域回復(重複不可＆対象ごとターン1回) ===")
{
    // 3a. e1: 緑シンボル扱い（軽減）＆ e2: 神技3（手札0枚は不可、1枚以上で全破棄→3ドロー、ターン1回）
    const s = game("x07-skill", false)
    const gw = putGw(s, "p1", HERMES, 6)
    // 緑コスト6軽減2のブランボアーがヘルメス1つでコスト5になる（e1）
    assert(effectiveCost(s, "p1", getCard(KENJU_C6)) === 5, `X07-3a: ヘルメスが緑シンボルとして軽減 (${effectiveCost(s, "p1", getCard(KENJU_C6))})`)
    // 手札0枚では神技起動不可
    s.players.p1.hand = []
    const errEmpty = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS45-X07-e2" })
    assert(errEmpty !== null, "X07-3a: 手札0枚では神技3を起動不可")
    // 手札1枚あれば起動可→全破棄して3ドロー
    s.players.p1.hand = [VANILLA]
    const errOk = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS45-X07-e2" })
    assert(errOk === null, `X07-3a: 神技3成功 (${errOk})`)
    assert(gw.cores === 3, `X07-3a: 3コアボイドへ (cores=${gw.cores})`)
    assert(s.players.p1.hand.length === 3, `X07-3a: 3ドロー (hand=${s.players.p1.hand.length})`)
    // 同ターン2回目は不可
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS45-X07-e2" })
    assert(err2 !== null, "X07-3a: 神技3はターン1回")
}
{
    // 3b. e3 & e4: ヘルメス2枚（Lv2）＋コスト6剣獣2体（spA, spB）＋コスト3剣獣＋剣獣アルティメット
    const s = game("x07-domain", true)
    putGw(s, "p1", HERMES, 5) // 1枚目 Lv2
    putGw(s, "p1", HERMES, 5) // 2枚目 Lv2
    const spA = putSpirit(s, "p1", KENJU_C6, 1) // Lv1 BP5000
    const spB = putSpirit(s, "p1", KENJU_C6, 1) // Lv1 BP5000
    const spLow = putSpirit(s, "p1", KENJU_C3, 1) // コスト3は対象外
    const ult = putUltimate(s, "p1", KENJU_ULT, 1) // アルティメットは対象外
    s.phase = "attack"
    // e3: 重複不可なので2枚あっても +10000（5000→15000）、コスト3やアルティメットは上がらない
    assert(effectiveBp(s, "p1", spA) === 15000, `X07-3b: 重複不可でBP+10000のみ (${effectiveBp(s, "p1", spA)})`)
    assert(effectiveBp(s, "p1", spLow) === getCard(KENJU_C3).levels[0]!.bp, "X07-3b: コスト3剣獣はBP上がらない")
    assert(effectiveBp(s, "p1", ult) === getCard(KENJU_ULT).levels[0]!.bp, "X07-3b: 剣獣アルティメットはBP上がらない")

    // ヘルパー：アタックしてブロックなし・フラッシュパスでバトル終了まで進める
    const runAttackToBattleEnd = (attacker: ReturnType<typeof putSpirit>) => {
        handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
    }

    // e4-1: spA の1回目アタック → 任意確認を「断る」→ 消費が戻るので回復せず、2回目でまた使える
    runAttackToBattleEnd(spA)
    assert(s.pendingChoice?.kind === "option", "X07-3b: spAバトル終了時に回復確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "X07-3b: 断り完了（重複不可なので2枚目は聞かれない）")
    assert(spA.isRested === true, "X07-3b: 断ったので疲労のまま")

    // spA を手動で回復させて2回目のアタック → 今度は「発動する」→ 回復する
    spA.isRested = false
    runAttackToBattleEnd(spA)
    assert(s.pendingChoice?.kind === "option", "X07-3b: 断ったので2回目でもう一度確認が出る（revertOnceUsed）")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice === null, "X07-3b: 発動完了")
    assert(spA.isRested === false, "X07-3b: spAが回復した")

    // e4-2: 同じ spA がもう1回アタックしてバトル終了 → ヘルメスが2枚あっても spA はもう回復できない！
    runAttackToBattleEnd(spA)
    assert(s.pendingChoice === null, "X07-3b: 2枚あっても同じspAはターン2回目回復不可")
    assert((spA.isRested as boolean) === true, "X07-3b: spAは疲労のまま")

    // e4-3: 別の剣獣 spB がアタックしてバトル終了 → 対象ごとなので spB は回復できる！
    runAttackToBattleEnd(spB)
    assert(s.pendingChoice?.kind === "option", "X07-3b: 別の剣獣spBには回復確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(spB.isRested === false, "X07-3b: spBが回復した")

    // e4-4: 剣獣アルティメットがアタックしてバトル終了 → スピリット限定なので確認は出ない
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    while (s.pendingChoice !== null) {
        if (s.pendingChoice.kind === "option") handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        else handleAction(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    }
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice === null, "X07-3b: 剣獣アルティメットには回復確認が出ない")
    assert(ult.isRested === true, "X07-3b: 剣獣アルティメットは回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2039）")
