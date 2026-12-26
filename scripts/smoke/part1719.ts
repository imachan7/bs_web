// smoke パート1719（BS39 u02：BS39-RV015-1 の合体ブレイヴ全バウンスと u02 全9枚の発火確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave, resistanceAgainst } from "../../server/src/logic/EffectModules"
import { instanceSymbolCount, refreshBlockedByRule } from "../../shared/rules"

const SIGURDRIVA = "BS39-030" // 勝利の戦姫シグルドリーヴァ（白・スピリット・コスト6）
const SCRAMBLE = "BS39-072" // スクランブルブースター（白・マジック・コスト3）
const SAILFISH = "BS39-RV011" // セイルフィッシュ（白・スピリット・コスト3）
const DOLPHING = "BS39-RV012" // ドルフィング（白・スピリット・コスト4）
const VACUUM = "BS39-RV041" // バキュームシンボル（白・マジック・コスト4）
const AQUA = "BS39-RVX04" // 宝瓶神機アクア・エリシオン（白・スピリット・コスト7）
const COLT = "BS39-RV015" // 星馬コルット（黄・スピリット・コスト3）
const KUJA = "BS39-RV016" // 星鳥クージャ（黄・スピリット・コスト4）
const VIERGE = "BS39-RVX05" // 戦神乙女ヴィエルジェ（黄・スピリット・コスト6）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const WHITE_SPIRIT = "BS01-093" // 甲精ディース（白・スピリット・コスト5）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const CANT_BOUNCE = "BS19-099" // フィールドマジック（cantBounce）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Uトリガー）
const BRAVE = "BS29-055" // コスト3以上のスピリット/アルティメット合体ブレイヴ（赤・召喚時BP4000以下破壊）
const IMAJIN = "BS39-048" // 雷魔神（赤・異魔神ブレイヴ・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SIGURDRIVA).name === "勝利の戦姫シグルドリーヴァ" && getCard(SIGURDRIVA).type === "spirit", "SIGURDRIVA確認")
    assert(getCard(SCRAMBLE).name === "スクランブルブースター" && getCard(SCRAMBLE).type === "magic", "SCRAMBLE確認")
    assert(getCard(SAILFISH).name === "セイルフィッシュ" && getCard(SAILFISH).type === "spirit", "SAILFISH確認")
    assert(getCard(DOLPHING).name === "ドルフィング" && getCard(DOLPHING).type === "spirit", "DOLPHING確認")
    assert(getCard(VACUUM).name === "バキュームシンボル" && getCard(VACUUM).type === "magic", "VACUUM確認")
    assert(getCard(AQUA).name === "宝瓶神機アクア・エリシオン" && getCard(AQUA).type === "spirit", "AQUA確認")
    assert(getCard(COLT).name === "星馬コルット" && getCard(COLT).type === "spirit", "COLT確認")
    assert(getCard(KUJA).name === "星鳥クージャ" && getCard(KUJA).type === "spirit", "KUJA確認")
    assert(getCard(VIERGE).name === "戦神乙女ヴィエルジェ" && getCard(VIERGE).type === "spirit", "VIERGE確認")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(BRAVE).type === "brave" && getCard(IMAJIN).type === "brave", "補助カード確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

console.log("=== 1. BS39-RV015-1 動く場面：相手のスピリットとアルティメットに合体したブレイヴすべてが手札に戻り、スピリット状態のブレイヴは残る ===")
{
    const s = game("rv015_move")
    const colt = putSpirit(s, "p1", COLT, 1)
    colt.isRested = true
    const hostSpirit = putSpirit(s, "p2", WHITE_SPIRIT, 1)
    const hostUlt = putUltimate(s, "p2", ULTIMATE, 3)
    const soloBrave = putSpirit(s, "p2", BRAVE, 1)
    const b1 = createInstance(BRAVE, s.turn, 0)
    const b2 = createInstance(BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostSpirit, b1)
    attachBrave(s, "p2", hostUlt, b2)
    const handBefore = s.players.p2.hand.length

    destroySpirit(s, "p1", colt.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })

    assert(s.players.p2.field.combinedBraves.length === 0, "合体していたブレイヴ2つがすべて離れた")
    assert(s.players.p2.hand.length === handBefore + 2, "相手の手札にブレイヴ2枚が戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === hostSpirit.instanceId), "合体元スピリットは場に残る")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === hostUlt.instanceId), "合体元アルティメットは場に残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === soloBrave.instanceId), "合体していないブレイヴは戻らない")
}

console.log("=== 2. BS39-RV015-1 動かない場面：バウンス耐性（cantBounce）で戻すのを拒まれたブレイヴは残る ===")
{
    const s = game("rv015_blocked")
    const colt = putSpirit(s, "p1", COLT, 1)
    colt.isRested = true
    const hostSpirit = putSpirit(s, "p2", WHITE_SPIRIT, 1)
    const b1 = createInstance(BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostSpirit, b1)
    s.players.p2.field.magics.push(createInstance(CANT_BOUNCE, s.turn, 0))
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p2.hand.length

    destroySpirit(s, "p1", colt.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })

    assert(s.players.p2.field.combinedBraves.length === 1, "バウンス耐性のある合体ブレイヴは場に残る")
    assert(s.players.p2.hand.length === handBefore, "相手の手札は増えない")
}

console.log("=== 3. BS39-RV015-2：回復状態は相手の効果を受けず、疲労状態では受ける ===")
{
    const s = game("rv015_e2")
    const colt = putSpirit(s, "p1", COLT, 1)
    const r1 = resistanceAgainst(s, "p1", colt, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(r1 !== null, "回復状態の星馬コルットは相手の効果を受けない")
    colt.isRested = true
    const r2 = resistanceAgainst(s, "p1", colt, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
    assert(r2 === null, "疲労状態の星馬コルットは相手の効果を受ける")
}

console.log("=== 4. BS39-030：召喚時7枚オープン手元置き＋相手スピリット/アルティメットアタック時回復 ===")
{
    const s = game("bs39_030")
    s.players.p1.deck = [IMAJIN, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const sig = putSpirit(s, "p1", SIGURDRIVA, 2)
    fireSummonTrigger(s, "p1", sig)
    assert(s.players.p1.tegamoto.includes(IMAJIN), "異魔神ブレイヴが手元に置かれた")
    assert(s.players.p1.trashCards.length === 6, "残り6枚が破棄された")

    s.turnPlayer = "p2"
    s.phase = "attack"
    sig.isRested = true
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId })
    assert(!sig.isRested, "相手スピリットのアタック時に機人が回復した")

    s.battle = null
    sig.isRested = true
    s.players.p1.deck = [SIGURDRIVA, SIGURDRIVA, SIGURDRIVA] // コスト6でUトリガーをガードさせる
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(!sig.isRested, "相手アルティメットのアタック時に機人が回復した")
}

console.log("=== 5. BS39-072：疲労状態でブロックでき、BP比べで破壊したとき2枚ドロー ===")
{
    const s = game("bs39_072")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const attacker = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const blocker = putSpirit(s, "p1", WHITE_SPIRIT, 1) // BP3000
    blocker.isRested = true
    s.players.p1.hand = [SCRAMBLE]
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "block", instanceId: blocker.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(s.players.p1.hand.length === handBefore + 2, "疲労ブロック後にBP比べで破壊して2枚ドロー")
}

console.log("=== 6. BS39-RV011：相手メインステップのブレイヴ耐性＋Lv2のスピリット/アルティメット耐性 ===")
{
    const s = game("bs39_rv011")
    s.turnPlayer = "p2"
    s.phase = "main"
    const sf = putSpirit(s, "p1", SAILFISH, 2)
    const rBrave = resistanceAgainst(s, "p1", sf, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "brave", sourceColors: ["red"] })
    assert(rBrave !== null, "相手メインステップに十冠スピリットは相手ブレイヴの効果を受けない")
    const rSpirit = resistanceAgainst(s, "p1", sf, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(rSpirit !== null, "Lv2のセイルフィッシュは相手スピリットの効果を受けない")
    const rUlt = resistanceAgainst(s, "p1", sf, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["red"] })
    assert(rUlt !== null, "Lv2のセイルフィッシュは相手アルティメットの効果を受けない")
}

console.log("=== 7. BS39-RV012：相手アタックステップ開始時に合体個体をアタック不可＋Lv2【超装甲：緑/白】 ===")
{
    const s = game("bs39_rv012")
    s.turnPlayer = "p2"
    s.phase = "main"
    const dol = putSpirit(s, "p1", DOLPHING, 2)
    const oppHost = putSpirit(s, "p2", WHITE_SPIRIT, 1)
    attachBrave(s, "p2", oppHost, createInstance(BRAVE, s.turn, 0))
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: oppHost.instanceId })
    assert(s.battle === null, "指定された合体スピリットはアタックできない")
    assert(resistanceAgainst(s, "p1", dol, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "ultimate", sourceColors: ["white"] }) !== null, "Lv2ドルフィングは白に対する【超装甲】を持つ")
}

console.log("=== 8. BS39-RV041：トリガーカウンター白ガード＋相手ターンフラッシュでシンボル1つ失う ===")
{
    const s = game("bs39_rv041_tc", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.deck = [SAILFISH, VANILLA, VANILLA] // 白コスト3 < アルティメットコスト4 でヒット
    s.players.p1.hand = [VACUUM]
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3) // Lv4 Uトリガー
    const ownTarget = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(s.pendingChoice !== null, "トリガーカウンターの使用確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice!.candidates[0]! })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ownTarget.instanceId), "トリガーカウンターでガードされ破壊を免れた")

    const s2 = game("bs39_rv041_flash", true)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.players.p1.deck = [SIGURDRIVA, SIGURDRIVA, SIGURDRIVA] // コスト6でUトリガーをガードさせる
    s2.players.p1.hand = [VACUUM]
    const oppUlt2 = putUltimate(s2, "p2", ULTIMATE, 3)
    handleAction(s2, "p2", { type: "attack", instanceId: oppUlt2.instanceId })
    const symBefore = instanceSymbolCount(oppUlt2)
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p1", { type: "resolveChoice", option: "究極" })
    assert(instanceSymbolCount(oppUlt2) === Math.max(0, symBefore - 1), "フラッシュで相手アルティメットのシンボルが1つ減った")
}

console.log("=== 9. BS39-RVX04：相手リフレッシュ不可＋合体中【超装甲】付与＋Lv3相手アルティメット回復不可 ===")
{
    const s = game("bs39_rvx04")
    const aqua = putSpirit(s, "p1", AQUA, 5) // Lv3
    attachBrave(s, "p1", aqua, createInstance(BRAVE, s.turn, 0))
    assert(spiritHasKeyword(s, "p1", aqua, "superArmor"), "合体中Lv2以上で神皇に【超装甲】が付与された")

    s.turnPlayer = "p2"
    s.phase = "refresh"
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    const oppNx = createInstance(NEXUS, s.turn, 0)
    oppNx.isRested = true
    s.players.p2.field.nexuses.push(oppNx)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    oppUlt.isRested = true
    refreshLevelAsOverrides(s)

    assert(refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "相手リフレッシュステップで合体していないスピリットは回復できない")
    assert(refreshBlockedByRule(s, "p2", oppNx, { by: "step" }), "相手リフレッシュステップで相手ネクサスは回復できない")
    s.phase = "main"
    assert(refreshBlockedByRule(s, "p2", oppUlt, { by: "effect", sourceType: "magic" }), "Lv3でステップ外でも相手アルティメットは回復できない")
    refreshSpirit(s, "p2", oppUlt, "magic")
    assert(oppUlt.isRested, "実際に回復が止まった")
}

console.log("=== 10. BS39-RV016：十冠の相手効果破壊時疲労残り＋Lv3相手破壊時1ドロー＆コア+1 ===")
{
    const s = game("bs39_rv016")
    const kuja = putSpirit(s, "p1", KUJA, 3) // Lv3
    const handBefore = s.players.p1.hand.length
    const resBefore = s.players.p1.reserve
    destroySpirit(s, "p1", kuja.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kuja.instanceId && sp.isRested), "相手の効果で破壊された十冠が疲労状態で残った")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.reserve === resBefore + 1, "Lv3効果で1ドロー＆ボイドからコア1個をリザーブに置いた")
}

console.log("=== 11. BS39-RVX05：召喚時ライフ+1＆バウンス＋コスト制限アタック不可＋破壊時手札戻り ===")
{
    const s = game("bs39_rvx05")
    s.players.p1.life = 4
    const oppTarget = putSpirit(s, "p2", VANILLA, 1)
    const vierge = putSpirit(s, "p1", VIERGE, 2) // Lv2
    fireSummonTrigger(s, "p1", vierge)
    assert(s.players.p1.life === 5, "ライフ5以下の召喚時でライフ+1")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "相手スピリット1体が手札に戻った")

    s.turnPlayer = "p2"
    s.phase = "attack"
    const cost3 = putSpirit(s, "p2", "BS01-008", 1) // メタルバーン（赤・コスト3・効果なし）
    assert(handleAction(s, "p2", { type: "attack", instanceId: cost3.instanceId }) !== null && s.battle === null, "相手アタックステップでコスト3の相手スピリットはアタックできない")
    // 回復状態の間、相手の効果を受けない星馬コルット（コスト3）には、この継続効果も効かない
    const immune = putSpirit(s, "p2", COLT, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: immune.instanceId }) === null && s.battle !== null, "相手の効果を受けないコスト3のスピリットはアタックできる")
    s.battle = null

    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", vierge.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2で神皇スピリットが相手によって破壊されたとき手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part1719）")
