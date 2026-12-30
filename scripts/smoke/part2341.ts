// smoke パート2341（BS50-X03 歴戦騎士ドルク・エヴィデンス：e2 Lv2 3体同時アタック。REST_PARTS_gw12.md・BS50_QA.md Q7995）
import {
    assert,
    createGame,
    destroySpirit,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { canCoAttackGroup, coAttackCandidatesFor } from "../../shared/rules/coAttack"

const DORCUS = "BS50-X03" // 歴戦騎士ドルク・エヴィデンス（緑・コスト5・殻人・Lv2コア3）
const ARES = "BS49-X08" // 創界神アレス（緑・創界神ネクサス・Lv2コア1【神域】）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人・シンボル1・BP3000/7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非殻人・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DORCUS).name === "歴戦騎士ドルク・エヴィデンス" && getCard(DORCUS).family.includes("殻人"), "DORCUS確認")
    assert(getCard(ARES).name === "創界神アレス" && getCard(ARES).type === "nexus", "ARES確認")
    assert(getCard(KAKUJIN).family.includes("殻人"), "KAKUJIN確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
    }
}

console.log("=== 1. ドルクLv2＋アレスLv2で3体同時アタック→ブロック無しで3体分ライフ減少・アタック回数1 ===")
{
    const s = game("three_coattack_unblocked")
    putOnField(s, "p1", ARES, 1) // Lv2
    const dorcus = putOnField(s, "p1", DORCUS, 3) // Lv2
    const k1 = putOnField(s, "p1", KAKUJIN, 1)
    const k2 = putOnField(s, "p1", KAKUJIN, 1)

    assert(canCoAttackGroup(s, "p1", dorcus, [k1, k2]) === null, "共有判定で3体同時アタック可")
    const candsAfter2 = coAttackCandidatesFor(s, "p1", dorcus, [k1])
    assert(candsAfter2.some((c) => c.instanceId === k2.instanceId), "2体目選択後も3体目の候補が返ること")
    assert(coAttackCandidatesFor(s, "p1", dorcus, [k1, k2]).length === 0, "3体揃ったらそれ以上の候補は出ないこと")

    const err = handleAction(s, "p1", { type: "attack", instanceId: dorcus.instanceId, coAttackerInstanceIds: [k1.instanceId, k2.instanceId] })
    assert(err === null, `3体同時アタック宣言が成功すること: ${err}`)
    assert(dorcus.isRested && k1.isRested && k2.isRested, "3体すべて疲労していること")
    assert(s.attacksThisTurn === 1, `アタック回数は1回分であること (got=${s.attacksThisTurn})`)

    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "相手はライフで受ける")
    assert(s.players.p2.life === 2, `3体分（1+1+1=3点）減ってライフ2になること (life=${s.players.p2.life})`)
    assert(s.battle === null, "バトル終了")
}

console.log("=== 2. 3体同時アタックに対して1体ブロック→残り2体が順番選択でライフを減らす ===")
{
    const s = game("three_coattack_one_blocked", true)
    putOnField(s, "p1", ARES, 1)
    const dorcus = putOnField(s, "p1", DORCUS, 3)
    const k1 = putOnField(s, "p1", KAKUJIN, 1)
    const k2 = putOnField(s, "p1", KAKUJIN, 1)
    const blk = putOnField(s, "p2", VANILLA, 1) // BP1000（ドルクBP10000に破壊される）

    assert(handleAction(s, "p1", { type: "attack", instanceId: dorcus.instanceId, coAttackerInstanceIds: [k1.instanceId, k2.instanceId] }) === null, "3体同時アタック宣言")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: k1.instanceId }) === null, "k1をブロック")
    assert(s.battle?.attackerInstanceId === k1.instanceId, "ブロックされたk1がattackerInstanceIdに昇格していること")
    assert((s.battle?.coAttackerInstanceIds?.length ?? 0) === 2, "残り2体がcoAttackerInstanceIdsにいること")
    closeFlash(s)

    // ブロックされていない残り2体（dorcus と k2）のどちらのシンボルから減らすかターンプレイヤーが選ぶ
    assert(s.pendingChoice?.kind === "target", `残り2体のライフ減少順の選択が出ること (got=${s.pendingChoice?.kind})`)
    if (s.pendingChoice?.kind === "target") {
        assert((s.pendingChoice.candidates ?? []).length === 2, "候補が残り2体であること")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: k2.instanceId }) === null, "k2を先に選択")
    }
    assert(s.players.p2.life === 3, `ブロックされなかった2体分（1+1=2点）減ってライフ3になること (life=${s.players.p2.life})`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blk.instanceId), "BP比較でブロッカーが破壊されていること")
    assert(s.battle === null, "バトル終了")
}

console.log("=== 3. Q7995: 3体同時アタック宣言後、ブロック前にドルクが場を離れても残った2体で同時アタック継続 ===")
{
    const s = game("q7995_dorcus_leaves")
    putOnField(s, "p1", ARES, 1)
    const dorcus = putOnField(s, "p1", DORCUS, 3)
    const k1 = putOnField(s, "p1", KAKUJIN, 1)
    const k2 = putOnField(s, "p1", KAKUJIN, 1)
    const blk = putOnField(s, "p2", VANILLA, 1)

    assert(handleAction(s, "p1", { type: "attack", instanceId: dorcus.instanceId, coAttackerInstanceIds: [k1.instanceId, k2.instanceId] }) === null, "3体同時アタック宣言")
    // ブロック前フラッシュ中にドルクが破壊される
    destroySpirit(s, "p1", dorcus.instanceId)
    assert(s.battle !== null, "ドルクが離れてもバトル継続")

    closeFlash(s)
    assert(s.battle !== null && s.battle.attackerInstanceId === k1.instanceId && s.battle.coAttackerInstanceIds?.[0] === k2.instanceId, "残った2体で同時アタックが継続していること")
    // ブロックできるのは1体だけ
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId, targetAttackerInstanceId: k1.instanceId }) === null, "残った2体のうちk1をブロック")
    closeFlash(s)
    assert(s.players.p2.life === 4, `ブロックされなかったk2でライフ1減って4になること (life=${s.players.p2.life})`)
    assert(s.battle === null, "バトル終了")
}

console.log("=== 4. 動かない場面（条件外）：ドルクLv1は最大2体・アレス無し/Lv1は同時アタック不可・4体は不可 ===")
{
    // 4a. ドルクLv1（コア1）→ 3体同時アタック不可（2体まで）
    const s1 = game("neg_dorcus_lv1")
    putOnField(s1, "p1", ARES, 1)
    const dorcus1 = putOnField(s1, "p1", DORCUS, 1) // Lv1
    const k1 = putOnField(s1, "p1", KAKUJIN, 1)
    const k2 = putOnField(s1, "p1", KAKUJIN, 1)
    assert(canCoAttackGroup(s1, "p1", dorcus1, [k1, k2]) !== null, "ドルクLv1では3体同時アタック不可")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: dorcus1.instanceId, coAttackerInstanceIds: [k1.instanceId, k2.instanceId] }) !== null, "サーバーも拒否すること")
    assert(canCoAttackGroup(s1, "p1", dorcus1, [k1]) === null, "アレスLv2があるので2体同時アタックは可能")

    // 4b. アレスが場に無い（ドルクLv2だけでは同時アタック不可）
    const s2 = game("neg_no_ares")
    const dorcus2 = putOnField(s2, "p1", DORCUS, 3) // Lv2
    const k3 = putOnField(s2, "p1", KAKUJIN, 1)
    const k4 = putOnField(s2, "p1", KAKUJIN, 1)
    assert(canCoAttackGroup(s2, "p1", dorcus2, [k3]) !== null, "アレス無しでは2体でも同時アタック不可")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: dorcus2.instanceId, coAttackerInstanceIds: [k3.instanceId, k4.instanceId] }) !== null, "サーバーも拒否すること")

    // 4c. アレスがLv1（コア0）→【神域】未発揮なので同時アタック不可
    const s3 = game("neg_ares_lv1")
    const ares3 = putOnField(s3, "p1", ARES, 0)
    ares3.cores = 0
    refreshLevelAsOverrides(s3)
    const dorcus3 = putOnField(s3, "p1", DORCUS, 3)
    const k5 = putOnField(s3, "p1", KAKUJIN, 1)
    const k6 = putOnField(s3, "p1", KAKUJIN, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: dorcus3.instanceId, coAttackerInstanceIds: [k5.instanceId, k6.instanceId] }) !== null, "アレスLv1では同時アタック不可")

    // 4d. 4体同時アタックは不可（上限3体）
    const s4 = game("neg_four_attackers")
    putOnField(s4, "p1", ARES, 1)
    const d4 = putOnField(s4, "p1", DORCUS, 3)
    const a = putOnField(s4, "p1", KAKUJIN, 1)
    const b = putOnField(s4, "p1", KAKUJIN, 1)
    const c = putOnField(s4, "p1", KAKUJIN, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: d4.instanceId, coAttackerInstanceIds: [a.instanceId, b.instanceId, c.instanceId] }) !== null, "4体同時アタックは拒否されること")
}

console.log("すべてのチェックに合格しました 🎉（part2341）")
