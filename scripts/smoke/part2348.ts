// smoke パート2348（CB09-037 仮面ライダーダークカブト ライダーフォーム。docs/design/REST_PARTS_gw15.md）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { leaveGrandwalkerToTrash, takeCoresFromGrandwalker } from "../../server/src/logic/grandwalker/cores"

const DARK_KABUTO = "CB09-037" // 仮面ライダーダークカブト ライダーフォーム（紫・コスト5・Lv1:1/4000, Lv2:3/6000, Lv3:6/10000）
const SASWORD = "CB09-004" // 仮面ライダーサソード ライダーフォーム（クロックアップ持ち）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1:1/1000）
const BIG_SPIRIT = "BS01-027" // 龍皇ジークフリード（赤・BP6000+）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス
const POISON_SHOOT = "BS01-129" // ポイズンシュート（フラッシュ：スピリット1体のコア1個をリザーブへ）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（フラッシュ：相手スピリット1体を手札へ戻す）
const GRANDWALKER = "SD51-CP01" // ヴィオレ魔ゐ -魔族side-（創界神ネクサス）
const FLASH_BUFF = "BS01-118" // コールオブロスト（フラッシュ：BP+2000。コスト支払い確認用）

function game(name: string, interactive = false): GameState {
    const s = createGame(`part2348-${name}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number, withSoul = false) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores: number, withSoul = false) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passFlash: ${err}`)
    }
}

function finishOptions(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const prompt = s.pendingChoice.prompt
        const opt = s.pendingChoice.options?.[0]
        if (opt === undefined) {
            assert(false, `予期しない非option選択: ${prompt}`)
            break
        }
        assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: opt }) === null, `選択応答: ${prompt}`)
    }
}

console.log("=== 0. カードデータ機械確認 ===")
{
    const c = getCard(DARK_KABUTO)
    assert(c.name === "仮面ライダーダークカブト ライダーフォーム" && c.type === "spirit" && c.cost === 5, "CB09-037基本項目")
    assert(c.effects.length === 3, "CB09-037は効果3本")
}

console.log("=== 1. BP比べによる破壊で[ソウルコア]がリザーブへ → 対話で1コスト支払って召喚できる（Q13718） ===")
{
    const s = game("bp-destroy-interactive", true)
    const weak = putSpirit(s, "p1", VANILLA, 1, true)
    const big = putSpirit(s, "p2", BIG_SPIRIT, 3)
    s.players.p1.hand = [DARK_KABUTO]
    s.players.p1.reserve = 3
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: weak.instanceId }) === null, "p1アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: big.instanceId }) === null, "p2ブロック")
    passFlash(s)
    // BP比べでp1のスピリットが破壊され、[ソウルコア]がリザーブへ → CB09-037の召喚確認
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO, `BP比べ破壊後にCB09-037召喚確認が出る: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚するを選ぶ")
    finishOptions(s)
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === DARK_KABUTO)
    assert(summoned !== undefined, "CB09-037が召喚された")
    assert(!s.players.p1.hand.includes(DARK_KABUTO), "手札から減った")
    assert(s.players.p1.trashCores === 1, `1コスト支払われた（trashCores=${s.players.p1.trashCores}）`)
}

console.log("=== 2. Q13717：場にいるCB09-037自身がバウンスされ[ソウルコア]がリザーブへ → 手札に戻った自身を召喚できる ===")
{
    const s = game("self-bounce-q13717", true)
    const dk = putSpirit(s, "p1", DARK_KABUTO, 2, true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [DREAM_RIBBON]
    s.players.p1.reserve = 3
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2ドリームリボン使用")
    // 対象にダークカブトを選ぶ
    assert(s.pendingChoice?.pid === "p2", "戻す対象選択")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: dk.instanceId }) === null, "ダークカブトを手札に戻す")
    // 手札に戻ったダークカブト自身に召喚確認が出る（Q13717）
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO, `Q13717: 戻った自身に召喚確認が出る: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "戻った自身を召喚")
    finishOptions(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DARK_KABUTO), "Q13717: バウンスされたCB09-037自身が再召喚された")
}

console.log("=== 3. クロックアップで[ソウルコア]をリザーブへ → 手札の2枚目・3枚目を召喚できる＆ブロック不可確認 ===")
{
    const s = game("clockup-and-two-in-hand", true)
    const dk = putSpirit(s, "p1", DARK_KABUTO, 2, true) // Lv1（アタック時e3は不発、e2クロックアップのみ）
    const blkNormal = putSpirit(s, "p2", VANILLA, 1)
    const blkClock = putSpirit(s, "p2", SASWORD, 2) // Lv2でクロックアップ持ち
    const blkUlt = putUltimate(s, "p2", ULTIMATE, 1)
    s.players.p1.hand = [DARK_KABUTO, DARK_KABUTO]
    s.players.p1.reserve = 6
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dk.instanceId }) === null, "ダークカブトLv1アタック")
    // クロックアップ発動確認
    assert(s.pendingChoice?.pid === "p1", `クロックアップ確認: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "クロックアップ発動")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアがリザーブへ移動")
    // 手札に2枚あるので解決順選択または1枚目の確認が出る
    let askedCount = 0
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        if (s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO) {
            askedCount += 1
            assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, `${askedCount}枚目を召喚`)
        } else {
            const prompt = s.pendingChoice.prompt
            const opt = s.pendingChoice.options?.[0]
            if (opt === undefined) {
                assert(false, `予期しない選択: ${prompt}`)
                break
            }
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: opt }) === null, `選択応答: ${prompt}`)
        }
    }
    assert(askedCount === 2, `手札2枚に対して2回聞かれた（askedCount=${askedCount}）`)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === DARK_KABUTO).length === 3, "場のダークカブトが3体になった")
    // ブロック可否確認
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blkNormal.instanceId }) !== null, "クロックアップ無しスピリットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blkUlt.instanceId }) !== null, "アルティメットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blkClock.instanceId }) === null, "クロックアップ持ちスピリットはブロック可")
}

console.log("=== 4. ライフの[ソウルコア]が減少してリザーブへ → CB09-037の召喚確認が出る ===")
{
    const s = game("life-soul-to-reserve", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.life = 2
    s.players.p2.soulCore = { zone: "life" }
    s.players.p2.hand = [DARK_KABUTO]
    s.players.p2.reserve = 3
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    // ライフの[ソウルコア]を含めるか選択
    assert(s.pendingChoice?.pid === "p2", `ライフのソウルコア選択: ${s.pendingChoice?.prompt}`)
    const includeSoul = s.pendingChoice!.options!.find((o) => o.includes("[ソウルコア]を含める"))
    assert(includeSoul !== undefined, "ソウルコアを含める選択肢がある")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: includeSoul! }) === null, "ソウルコアを含める")
    // リザーブに置かれたのでCB09-037召喚確認が出る
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO, `ライフ減少でリザーブにソウルコア→召喚確認: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "召喚する" }) === null, "召喚する")
    finishOptions(s)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === DARK_KABUTO), "ライフのソウルコア移動からCB09-037を召喚できた")
}

console.log("=== 5. 相手の効果のコア除去で[ソウルコア]がリザーブへ（消滅を伴う1回の解決でも1回だけ聞く） ===")
{
    const s = game("core-removal-vanish-once", true)
    const target = putSpirit(s, "p1", VANILLA, 1, true) // コア1（[ソウルコア]のみ）→除去で消滅も起きる
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [DARK_KABUTO]
    s.players.p1.reserve = 3
    s.players.p2.hand = [POISON_SHOOT]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2ポイズンシュート")
    assert(s.pendingChoice?.pid === "p2", "コア除去対象選択")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: target.instanceId }) === null, "ソウルコアのみのスピリットから1個除去")
    // 消滅まで終わった後にCB09-037の召喚確認がちょうど1回だけ出る
    let askedCount = 0
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        if (s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO) {
            askedCount += 1
            assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === target.instanceId), "消滅が完了してから聞かれている")
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚しない")
        } else {
            const opt = s.pendingChoice.options?.[0]
            if (opt === undefined) {
                assert(false, `予期しない選択: ${s.pendingChoice.prompt}`)
                break
            }
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: opt }) === null, `選択応答: ${s.pendingChoice.prompt}`)
        }
    }
    assert(askedCount === 1, `コア除去＋消滅の1回の解決で1回だけ聞かれた（askedCount=${askedCount}）`)
}

console.log("=== 6. 創界神ネクサスから[ソウルコア]がリザーブへ → CB09-037の召喚確認が出る ===")
{
    // 6a: 創界神ネクサスからのコア移動（takeCoresFromGrandwalker to ownerReserve）
    const s = game("gw-cores-to-reserve", true)
    const gw = putGrandwalker(s, "p1", GRANDWALKER, 1, true)
    s.players.p1.hand = [DARK_KABUTO]
    s.players.p1.reserve = 3
    toAttackPhase(s)
    takeCoresFromGrandwalker(s, "p1", gw, 1, "ownerReserve", "p1", null, "テスト")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO, `創界神からリザーブへ→召喚確認: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚しない")

    // 6b: 創界神ネクサス破壊（leaveGrandwalkerToTrash）
    const s2 = game("gw-destroy-to-reserve", true)
    const gw2 = putGrandwalker(s2, "p1", GRANDWALKER, 1, true)
    s2.players.p1.hand = [DARK_KABUTO]
    s2.players.p1.reserve = 3
    toAttackPhase(s2)
    leaveGrandwalkerToTrash(s2, "p1", gw2, "テスト")
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.handFreeSummon?.cardId === DARK_KABUTO, `創界神破壊でリザーブへ→召喚確認: ${s2.pendingChoice?.prompt}`)
}

console.log("=== 7. 聞かれない条件（メインステップ／トラッシュ行き／1コスト＋維持コア不足／コスト支払い） ===")
{
    // 7a: メインステップでは聞かれない
    const sMain = game("neg-main-step", true)
    const gw = putGrandwalker(sMain, "p1", GRANDWALKER, 1, true)
    sMain.players.p1.hand = [DARK_KABUTO]
    sMain.players.p1.reserve = 3
    sMain.phase = "main"
    takeCoresFromGrandwalker(sMain, "p1", gw, 1, "ownerReserve", "p1", null, "テスト")
    assert(sMain.pendingChoice === null, "メインステップでは聞かれない")

    // 7b: コスト支払いでは聞かれない（場の[ソウルコア]を支払いに使ってもトラッシュ行きなので聞かれない）
    const sCost = game("neg-pay-cost", true)
    const atk = putSpirit(sCost, "p1", VANILLA, 5, true)
    sCost.players.p1.hand = [FLASH_BUFF, DARK_KABUTO]
    sCost.players.p1.reserve = 0
    toAttackPhase(sCost)
    assert(handleAction(sCost, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(sCost, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const castErr = handleAction(sCost, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: atk.instanceId, count: 3, includeSoulCore: true }] })
    assert(castErr === null, `p1フラッシュ使用: ${castErr}`)
    let guard = 0
    while (sCost.pendingChoice && guard++ < 20) {
        assert(sCost.pendingChoice.handFreeSummon?.cardId !== DARK_KABUTO, `コスト支払いではCB09-037は聞かれない: ${sCost.pendingChoice.prompt}`)
        const opt = sCost.pendingChoice.options?.[0]
        if (opt !== undefined) assert(handleAction(sCost, sCost.pendingChoice.pid, { type: "resolveChoice", option: opt }) === null, "選択応答")
        else if (sCost.pendingChoice.candidates[0]) assert(handleAction(sCost, sCost.pendingChoice.pid, { type: "resolveChoice", instanceId: sCost.pendingChoice.candidates[0] }) === null, "対象選択")
        else break
    }

    // 7c: コスト＋維持コアが払えない（リザーブがソウルコア1個のみ、場に余剰コアなし）ときは聞かれない
    const sPoor = game("neg-cannot-pay", true)
    const gwPoor = putGrandwalker(sPoor, "p1", GRANDWALKER, 1, true)
    sPoor.players.p1.hand = [DARK_KABUTO]
    sPoor.players.p1.reserve = 0 // リザーブへソウルコア1個来ても合計1コア（1コスト＋維持1＝2コア必要なので払えない）
    toAttackPhase(sPoor)
    takeCoresFromGrandwalker(sPoor, "p1", gwPoor, 1, "ownerReserve", "p1", null, "テスト")
    assert(sPoor.pendingChoice === null, "1コスト＋維持コアを払えないときは聞かれない")
}

console.log("=== 8. Lv2・Lv3アタック時：相手のスピリット1体を相手が破壊する（アルティメット不可・Lv1不発） ===")
{
    const s = game("lv2-on-attack-opponent-chooses", true)
    const dk = putSpirit(s, "p1", DARK_KABUTO, 3) // Lv2（ソウルコアなしなのでクロックアップ不発）
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1)
    const oppSp2 = putSpirit(s, "p2", BIG_SPIRIT, 1)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dk.instanceId }) === null, "ダークカブトLv2アタック")
    // 選ぶのは相手（p2）、候補はスピリット2体のみでアルティメットは含まれない
    assert(s.pendingChoice?.pid === "p2", `相手が選ぶ破壊対象選択: pid=${s.pendingChoice?.pid}`)
    const ids = s.pendingChoice!.candidates
    assert(ids.includes(oppSp1.instanceId) && ids.includes(oppSp2.instanceId), "相手スピリット2体が候補")
    assert(!ids.includes(oppUlt.instanceId), "アルティメットは候補に含まれない")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: oppSp1.instanceId }) === null, "p2が破壊対象を選ぶ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp1.instanceId), "選んだ相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp2.instanceId), "選ばなかった相手スピリットは残る")
}

console.log("すべてのチェックに合格しました 🎉（part2348）")
