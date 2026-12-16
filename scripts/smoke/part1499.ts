// smoke パート1499（BSC20_24 u23：BSC22-082〜089 白リバイバル8枚の動作確認）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { moveSoulCore, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import type { GameState, PlayerId } from "./helpers"

const C082 = "BSC22-082" // ウル・ディーネ（白・コスト3）
const C083 = "BSC22-083" // ラビクリスタ（白・コスト3）
const C084 = "BSC22-084" // ガトリングスタンド（白・コスト3・バニラ）
const C085 = "BSC22-085" // エレファンタイト（白・コスト4）
const C086 = "BSC22-086" // クイーン・ワルキューレ（白・コスト4）
const C087 = "BSC22-087" // メタルディー・バグ（白・コスト4）
const C088 = "BSC22-088" // タワーミットクラブ（白・コスト4）
const C089 = "BSC22-089" // デュアルキャノン・ベル（白・コスト4・バニラ）

const RED_SP = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE_SP = "BS01-027" // ウィル・オーブ（紫・スピリット）
const RED_NX = "BS01-101" // 古龍の縄張り（赤・ネクサス）
const RED_MAGIC = "BS01-121" // フレイムダンス（赤・マジック・フラッシュBP4000以下1体破壊）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C082).name === "ウル・ディーネ" && getCard(C082).type === "spirit", "C082はウル・ディーネ")
    assert(getCard(C083).name === "ラビクリスタ" && getCard(C083).type === "spirit", "C083はラビクリスタ")
    assert(getCard(C084).name === "ガトリングスタンド" && getCard(C084).effects.length === 0, "C084はバニラ")
    assert(getCard(C085).name === "エレファンタイト" && getCard(C085).type === "spirit", "C085はエレファンタイト")
    assert(getCard(C086).name === "クイーン・ワルキューレ" && getCard(C086).type === "spirit", "C086はクイーン・ワルキューレ")
    assert(getCard(C087).name === "メタルディー・バグ" && getCard(C087).type === "spirit", "C087はメタルディー・バグ")
    assert(getCard(C088).name === "タワーミットクラブ" && getCard(C088).type === "spirit", "C088はタワーミットクラブ")
    assert(getCard(C089).name === "デュアルキャノン・ベル" && getCard(C089).effects.length === 0, "C089はバニラ")
    assert(getCard(RED_SP).name === "ロクケラトプス" && getCard(RED_SP).colors.includes("red"), "RED_SPは赤スピリット")
    assert(getCard(PURPLE_SP).name === "ウィル・オーブ" && getCard(PURPLE_SP).colors.includes("purple"), "PURPLE_SPは紫スピリット")
    assert(getCard(RED_NX).name === "古龍の縄張り" && getCard(RED_NX).type === "nexus", "RED_NXはネクサス")
    assert(getCard(RED_MAGIC).name === "フレイムダンス" && getCard(RED_MAGIC).type === "magic", "RED_MAGICはマジック")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "RED_ULTは赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SP)
    s.turnPlayer = "p1"
    s.phase = "main"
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

console.log("=== 1. BSC22-082 ウル・ディーネ：アタック時コア+1／Lv2ソウルコアで破壊時に疲労で残る ===")
{
    const s = game("c082-attack")
    enableSoulCore(s)
    const me = putSpirit(s, "p1", C082, 1)
    s.phase = "attack"
    const resBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(s.players.p1.reserve === resBefore + 1, "アタック時ボイドからリザーブ+1")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    // ブロック時は増えない
    const s2 = game("c082-block")
    const oppAtk = putSpirit(s2, "p2", RED_SP, 1)
    const meBlk = putSpirit(s2, "p1", C082, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const resBlk = s2.players.p1.reserve
    assert(act(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(declareBlock(s2, "p1", meBlk.instanceId) === null, "ブロック")
    assert(s2.players.p1.reserve === resBlk, "ブロック時にはリザーブは増えない")
}
{
    // Lv2 + ソウルコアで破壊時に疲労状態で残る
    const s = game("c082-revive-ok")
    enableSoulCore(s)
    const me = putSpirit(s, "p1", C082, 1) // 通常1 + ソウル1 = 2 (Lv2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [RED_MAGIC]
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: me.instanceId }) === null, "フレイムダンスで破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "ソウルコアありLv2はフィールドに残る")
    assert(me.isRested === true, "疲労状態で残る")
    assert(soulCoreOnInstance(s.players.p1, me.instanceId), "ソウルコアも載ったまま")

    // ソウルコアなしLv2は破壊でトラッシュへ
    const sNg = game("c082-revive-nosoul")
    enableSoulCore(sNg)
    const meNg = putSpirit(sNg, "p1", C082, 2)
    sNg.players.p2.hand = [RED_MAGIC]
    sNg.turnPlayer = "p2"
    sNg.phase = "main"
    assert(act(sNg, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: meNg.instanceId }) === null, "フレイムダンスで破壊")
    assert(!sNg.players.p1.field.spirits.some((sp) => sp.instanceId === meNg.instanceId), "ソウルコアなしでは残らない")
}

console.log("=== 2. BSC22-083 ラビクリスタ：赤・紫スピリットからブロックされない ===")
{
    const s = game("c083-unblockable")
    const me = putSpirit(s, "p1", C083, 1)
    const oppRed = putSpirit(s, "p2", RED_SP, 1)
    const oppPurple = putSpirit(s, "p2", PURPLE_SP, 1)
    const oppRedUlt = putUltimate(s, "p2", RED_ULT, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(declareBlock(s, "p2", oppRed.instanceId) !== null, "赤スピリットはブロックできない")
    assert(declareBlock(s, "p2", oppPurple.instanceId) !== null, "紫スピリットはブロックできない")
    assert(declareBlock(s, "p2", oppRedUlt.instanceId) === null, "赤アルティメットはブロックできる")

    // 白スピリットもブロックできる
    const s2 = game("c083-white-ok")
    const me2 = putSpirit(s2, "p1", C083, 1)
    const oppW = putSpirit(s2, "p2", C084, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタック")
    assert(declareBlock(s2, "p2", oppW.instanceId) === null, "白スピリットはブロックできる")
}

console.log("=== 3. BSC22-084 ガトリングスタンド・BSC22-089 デュアルキャノン・ベル（バニラ） ===")
{
    const s = game("c084-c089")
    s.players.p1.hand = [C084, C089]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ガトリングスタンドを召喚")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "デュアルキャノン・ベルを召喚")
    assert(s.players.p1.field.spirits.length === 2, "2体とも場に並ぶ")
}

console.log("=== 4. BSC22-085 エレファンタイト：ブロック時BP+5000＆相手スピリット1体を手札へ ===")
{
    const s = game("c085-block-spirit")
    const oppAtk = putSpirit(s, "p2", RED_SP, 1)
    const me = putSpirit(s, "p1", C085, 1) // Lv1 BP4000
    assert(effectiveBp(s, "p1", me) === 4000, "ブロック前はBP4000")
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(declareBlock(s, "p1", me.instanceId) === null, "エレファンタイトでブロック")
    assert(effectiveBp(s, "p1", me) === 9000, "ブロック中はBP+5000で9000")
    assert(s.players.p2.hand.includes(RED_SP) && s.players.p2.field.spirits.length === 0, "相手スピリット1体が手札に戻った")

    // 相手アルティメットは戻せない（BP+5000は付く）
    const s2 = game("c085-block-ult")
    const oppUlt = putUltimate(s2, "p2", RED_ULT, 1)
    const me2 = putSpirit(s2, "p1", C085, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(act(s2, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "相手アルティメットがアタック")
    assert(declareBlock(s2, "p1", me2.instanceId) === null, "ブロック")
    assert(effectiveBp(s2, "p1", me2) === 9000, "ブロック中BP+5000は付く")
    assert(s2.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手アルティメットは手札に戻せない")
}

console.log("=== 5. BSC22-086 クイーン・ワルキューレ：耐性＆Lv2バトル時ソウルコアで回復 ===")
{
    // 相手マジックの効果を受けない
    const s = game("c086-immune")
    const me = putSpirit(s, "p1", C086, 1) // Lv1 BP2000
    s.players.p2.hand = [RED_MAGIC]
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: me.instanceId }) !== null, "相手マジックの対象に選べない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "破壊されず場に残る")

    // Lv2 バトル時（対話）：ソウルコアをトラッシュに置くことで回復
    const s2 = game("c086-refresh-ok", true)
    enableSoulCore(s2)
    const me2 = putSpirit(s2, "p1", C086, 3) // 通常3 + ソウル1 = 4 (Lv2)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: me2.instanceId })
    refreshLevelAsOverrides(s2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "Lv2でアタック")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "任意コストの確認待ちが立つ")
    const yesOpt = (s2.pendingChoice!.options ?? []).find((o) => !o.includes("発動しない") && !o.includes("使わない"))
    assert(yesOpt !== undefined, "承諾の選択肢がある")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: yesOpt! }) === null, "承諾して再開")
    assert(me2.isRested === false, "クイーン・ワルキューレが回復した")
    assert(soulCoreInTrash(s2.players.p1), "ソウルコアが自分のトラッシュへ移った")

    // ソウルコアが無いときは確認が出ず回復しない
    const s3 = game("c086-refresh-nosoul", true)
    enableSoulCore(s3)
    const me3 = putSpirit(s3, "p1", C086, 4) // Lv2だがソウルコアはリザーブ
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "ソウルコアなしでアタック")
    assert(s3.pendingChoice === null, "ソウルコアが無ければ確認は出ない")
    assert(me3.isRested === true, "回復しない")
}

console.log("=== 6. BSC22-087 メタルディー・バグ：召喚時お互いのスピリットから1個ずつトラッシュへ＆Lv2破壊時手札へ ===")
{
    // 22-087-1：お互いのスピリットすべてから1個ずつトラッシュへ、0個は消滅。アルティメット・ネクサスは対象外
    const s = game("c087-summon", true)
    enableSoulCore(s)
    const ownKeep = putSpirit(s, "p1", C084, 2)
    const ownVanish = putSpirit(s, "p1", RED_SP, 1)
    const oppSoul = putSpirit(s, "p2", C084, 1) // 通常1 + ソウル1 = 2
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: oppSoul.instanceId })
    const oppUlt = putUltimate(s, "p2", RED_ULT, 2)
    const oppNx = putNexus(s, "p2", RED_NX, 2)
    s.players.p1.hand = [C087]
    // 召喚（コア2個で召喚 → 維持コアとしてソウルコアが載り通常1＋ソウル1、召喚時効果で自身からも1個トラッシュへ行き残り1個）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "メタルディー・バグを召喚")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "自分のソウルコア持ちスピリットに先に確認が立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "自分が含めるを選択")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "相手のソウルコア持ちスピリットに確認が立つ")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "相手が含めるを選択")
    assert(ownKeep.cores === 1, "自分のスピリットから1個トラッシュへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ownVanish.instanceId), "コア0個になったスピリットは消滅")
    assert(soulCoreInTrash(s.players.p1), "自分のスピリットからソウルコアがトラッシュへ")
    assert(oppSoul.cores === 1 && soulCoreInTrash(s.players.p2), "相手のスピリットからソウルコアがトラッシュへ")
    assert(oppUlt.cores === 2 && oppNx.cores === 2, "アルティメット・ネクサスのコアは動かない")

    // 22-087-1（残す）：p1 が残すを選ぶと通常コアがトラッシュへ行きソウルコアは自身に残る
    const sKeep = game("c087-summon-keep", true)
    enableSoulCore(sKeep)
    const oppSoulKeep = putSpirit(sKeep, "p2", C084, 1)
    moveSoulCore(sKeep.players.p2, { zone: "instance", instanceId: oppSoulKeep.instanceId })
    sKeep.players.p1.hand = [C087]
    assert(handleAction(sKeep, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "メタルディー・バグを召喚（残す）")
    assert(sKeep.pendingChoice !== null && sKeep.pendingChoice.pid === "p1", "自分のソウルコア持ちスピリットに確認が立つ（残す）")
    assert(handleAction(sKeep, "p1", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "自分が残すを選択")
    assert(sKeep.pendingChoice !== null && sKeep.pendingChoice.pid === "p2", "相手のソウルコア持ちスピリットに確認が立つ（残す）")
    assert(handleAction(sKeep, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "相手が残すを選択")
    const summonedKeep = sKeep.players.p1.field.spirits.find((sp) => sp.cardId === C087)
    assert(summonedKeep !== undefined && summonedKeep.cores === 1 && soulCoreOnInstance(sKeep.players.p1, summonedKeep.instanceId), "自分は通常コアがトラッシュへ行きソウルコアは残る")
    assert(oppSoulKeep.cores === 1 && soulCoreOnInstance(sKeep.players.p2, oppSoulKeep.instanceId), "相手も通常コアがトラッシュへ行きソウルコアは残る")

    // 22-087-2：Lv2破壊時手札に戻る／Lv1では戻らない
    const s2 = game("c087-revive-lv2")
    const me2 = putSpirit(s2, "p1", C087, 2) // Lv2
    s2.players.p2.hand = [RED_MAGIC]
    s2.turnPlayer = "p2"
    s2.phase = "main"
    assert(act(s2, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: me2.instanceId }) === null, "Lv2を破壊")
    assert(s2.players.p1.hand.includes(C087) && !s2.players.p1.trashCards.includes(C087), "Lv2破壊で手札に戻る")

    const s3 = game("c087-revive-lv1")
    const me3 = putSpirit(s3, "p1", C087, 1) // Lv1
    s3.players.p2.hand = [RED_MAGIC]
    s3.turnPlayer = "p2"
    s3.phase = "main"
    assert(act(s3, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: me3.instanceId }) === null, "Lv1を破壊")
    assert(!s3.players.p1.hand.includes(C087) && s3.players.p1.trashCards.includes(C087), "Lv1破壊では手札に戻らずトラッシュへ")
}

console.log("=== 7. BSC22-088 タワーミットクラブ：自分のネクサス1つにつきBP+5000 ===")
{
    const s = game("c088-nexus-bp")
    const me = putSpirit(s, "p1", C088, 1) // Lv1 BP2000
    putNexus(s, "p2", RED_NX, 0)
    assert(effectiveBp(s, "p1", me) === 2000, "相手のネクサスだけではBPが上がらない")
    putNexus(s, "p1", RED_NX, 0)
    putNexus(s, "p1", RED_NX, 0)
    assert(effectiveBp(s, "p1", me) === 12000, "自分のネクサス2つでBP+10000（2000→12000）")
}

console.log("すべてのチェックに合格しました 🎉（part1499）")
