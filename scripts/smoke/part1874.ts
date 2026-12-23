// smoke パート1874（BS40 u08a：BS40-033 / BS40-070 / BS40-RV002 / SD37-007 / SD37-008 / SD37-010 / SD37-X01 / SD38-X01・F18・F9）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { soulCoreInTrash } from "../../server/src/logic/soulCore"
import { KEYWORD_REGISTRY } from "../../shared/keywords"

const OOKABUTO = "BS40-033" // 鎧武神オオカブト（緑・コスト8・殻人）
const NEST = "BS40-070" // 巨鳥の巣（緑・コスト3・ネクサス）
const DYLANOS = "BS40-RV002" // 暴双龍ディラノス（赤・コスト5・地竜/皇獣）
const SHIELD = "SD37-007" // 盾獣シールダーテル（赤・コスト6・皇獣・《煌臨：コスト3以上》）
const EVOL = "SD37-008" // 新星砲皇エヴォル・ティーガ（赤・コスト7・皇獣・【煌砲撃】）
const RELIC = "SD37-010" // 赤の聖遺物（赤・コスト3・ネクサス）
const REVOL = "SD37-X01" // 砲撃の神皇リボル・ティーガ・零式（赤・コスト8・皇獣・【砲撃零式】）
const VEIL = "SD38-X01" // 翼龍皇ジークフリード・ヴェール（緑・コスト9・古竜/爪鳥・《煌臨：コスト6以上》）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const SHIROENA = "SD38-001" // シロエナ（緑・コスト1・歌鳥/爪鳥）
const K_GREEN = "BS40-031" // 煌牙狼ウルフズベリア（緑・《煌臨：コスト3以上》）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット・Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OOKABUTO).name === "鎧武神オオカブト" && getCard(OOKABUTO).cost === 8, "BS40-033")
    assert(getCard(NEST).name === "巨鳥の巣" && getCard(NEST).type === "nexus", "BS40-070")
    assert(getCard(DYLANOS).name === "暴双龍ディラノス" && getCard(DYLANOS).cost === 5, "BS40-RV002")
    assert(getCard(SHIELD).name === "盾獣シールダーテル" && getCard(SHIELD).cost === 6, "SD37-007")
    assert(getCard(EVOL).name === "新星砲皇エヴォル・ティーガ" && getCard(EVOL).cost === 7, "SD37-008")
    assert(getCard(RELIC).name === "赤の聖遺物" && getCard(RELIC).type === "nexus", "SD37-010")
    assert(getCard(REVOL).name === "砲撃の神皇リボル・ティーガ・零式" && getCard(REVOL).cost === 8, "SD37-X01")
    assert(getCard(VEIL).name === "翼龍皇ジークフリード・ヴェール" && getCard(VEIL).cost === 9, "SD38-X01")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(SHIROENA).name === "シロエナ" && getCard(SHIROENA).cost === 1, "SD38-001")
    assert(hasKeyword(K_GREEN, "kourin") && getCard(K_GREEN).colors[0] === "green", "BS40-031")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "BS24-058")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].trashCards = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

// 《煌臨》とフラッシュの起動能力は、バトル中のフラッシュでしか使えない。p1 の別のスピリットでアタックして p1 に優先権を渡し、
// use の結果（エラー文か null）を返してから、そのバトルを無かったことにする
function inOwnFlash(s: GameState, use: () => string | null): string | null {
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "p1 が別のスピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1 に優先権")
    const err = use()
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const ans = pc.options !== undefined ? { option: pc.options[0]! } : pc.cardIndices !== undefined ? { cardIndex: pc.cardIndices[0]! } : { instanceId: pc.candidates[0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
    }
    s.battle = null
    s.isFlashTiming = false
    s.flashCount = 0
    s.priorityPlayer = null as never
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== dummy)
    refreshLevelAsOverrides(s)
    return err
}

console.log("=== 1. F9: 【砲撃零式】登録と【砲撃】との非包含（Q16845） ===")
{
    assert(KEYWORD_REGISTRY.hogekiZeroshiki.label === "砲撃零式", "F9: hogekiZeroshiki のラベル")
    assert(hasKeyword(REVOL, "hogekiZeroshiki"), "F9: SD37-X01 は【砲撃零式】を持つ")
    assert(!hasKeyword(REVOL, "hogeki"), "F9: 【砲撃】として扱わない（Q16845）")
}

console.log("=== 2. BS40-033 鎧武神オオカブト（e1: 消滅/破壊後バースト / e2: 煌臨後ライフ減少追加） ===")
{
    // e1: 相手の効果破壊後バースト → 疲労相手4体手札戻し＋自身召喚
    const s = game("033-e1-destroy")
    s.turnPlayer = "p2"
    s.phase = "main"
    placeBurst(s, "p1", OOKABUTO)
    putSpirit(s, "p1", VANILLA, 1)
    for (let i = 0; i < 4; i++) putSpirit(s, "p2", VANILLA, 1, true)
    const oppActive = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p2.hand = [EVOL] // 召喚時効果でBP13000以下のp1スピリットを破壊
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2がEVOLを召喚してp1スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppActive.instanceId), "BS40-033-e1: 回復状態の相手スピリットは残る")
    assert(s.players.p2.field.spirits.filter((sp) => sp.isRested).length === 0, "BS40-033-e1: 疲労状態の相手スピリット4体が手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === OOKABUTO), "BS40-033-e1: 自身が無償召喚される")

    // e2: Lv2アタック → フラッシュで《煌臨》 → アタックでライフ減少 → 追加で1点減少
    const s2 = game("033-e2-kourin-life")
    const oka = putSpirit(s2, "p1", OOKABUTO, 3) // Lv2 (3コア)
    s2.players.p1.hand = [SHIELD]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: oka.instanceId }) === null, "BS40-033 Lv2アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: oka.instanceId }) === null, "オオカブトに煌臨")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s2.players.p2.life === 3, `BS40-033-e2: アタック1点＋追加1点でライフ3（実際:${s2.players.p2.life}）`)

    // e2 負例: 煌臨しない場合は追加ダメージなし
    const s3 = game("033-e2-no-kourin")
    const oka3 = putSpirit(s3, "p1", OOKABUTO, 3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: oka3.instanceId }) === null, "BS40-033 Lv2アタック(煌臨なし)")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s3.players.p2.life === 4, `BS40-033-e2 負例: 煌臨しなければライフ4（実際:${s3.players.p2.life}）`)
}

console.log("=== 3. BS40-070 巨鳥の巣（e1: 煌臨コアブ / e2・F18: 自身のコアすべて最低3個→爪鳥コスト5以下無償召喚） ===")
{
    // e1: 自分のアタックステップに自分が《煌臨》→ ボイドからこのネクサスに1個
    const s = game("070-e1")
    const nest = putNexus(s, "p1", NEST, 0)
    const host = putSpirit(s, "p1", DYLANOS, 1)
    s.players.p1.hand = [SHIELD]
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "自分アタックステップに煌臨")
    assert(nest.cores === 1, `BS40-070-e1: 巨鳥の巣にコア1個追加（実際:${nest.cores}）`)

    // e1 負例: 相手のアタックステップの自分の《煌臨》では増えない
    const sOpp = game("070-e1-opp")
    sOpp.turnPlayer = "p2"
    const oppAtk = putSpirit(sOpp, "p2", VANILLA, 1)
    const nestOpp = putNexus(sOpp, "p1", NEST, 0)
    const hostOpp = putSpirit(sOpp, "p1", DYLANOS, 1)
    sOpp.players.p1.hand = [SHIELD]
    assert(handleAction(sOpp, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック宣言")
    assert(handleAction(sOpp, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOpp.instanceId }) === null, "相手アタックステップに煌臨")
    assert(nestOpp.cores === 0, `BS40-070-e1 負例: 相手アタックステップでは増えない（実際:${nestOpp.cores}）`)

    // e2 (F18): コア4個（うちソウルコア含む）をすべてトラッシュへ → 爪鳥コスト5以下を無償召喚
    const s2 = game("070-e2-ok")
    const nest2 = putNexus(s2, "p1", NEST, 4)
    s2.players.p1.soulCore = { zone: "instance", instanceId: nest2.instanceId }
    s2.players.p1.hand = [SHIROENA]
    const trashBefore = s2.players.p1.trashCores
    assert(inOwnFlash(s2, () => handleAction(s2, "p1", { type: "activateAbility", instanceId: nest2.instanceId, effectId: "BS40-070-e2" })) === null, "F18: コア4個で起動成功")
    assert(nest2.cores === 0, `F18: 巨鳥の巣のコアが0（実際:${nest2.cores}）`)
    assert(s2.players.p1.trashCores === trashBefore + 4, `F18: 4個すべてトラッシュへ（実際:${s2.players.p1.trashCores - trashBefore}）`)
    assert(soulCoreInTrash(s2.players.p1), "F18: ソウルコアもトラッシュへ")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SHIROENA), "BS40-070-e2: シロエナを無償召喚")

    // e2 負例1: コア2個（最低3個未満）では起動できない
    const sLow = game("070-e2-low")
    const nestLow = putNexus(sLow, "p1", NEST, 2)
    sLow.players.p1.hand = [SHIROENA]
    assert(inOwnFlash(sLow, () => handleAction(sLow, "p1", { type: "activateAbility", instanceId: nestLow.instanceId, effectId: "BS40-070-e2" })) !== null, "F18 負例: コア2個では起動不可")

    // e2 負例2: 手札がコスト6以上の爪鳥のみでは起動できない
    const sHigh = game("070-e2-highcost")
    const nestHigh = putNexus(sHigh, "p1", NEST, 3)
    sHigh.players.p1.hand = [VEIL] // 爪鳥コスト9
    assert(inOwnFlash(sHigh, () => handleAction(sHigh, "p1", { type: "activateAbility", instanceId: nestHigh.instanceId, effectId: "BS40-070-e2" })) !== null, "BS40-070-e2 負例: コスト9の爪鳥しか無く起動不可")

    // e2 対話: 候補2枚から選んで召喚
    const sInt = game("070-e2-interactive", true)
    const nestInt = putNexus(sInt, "p1", NEST, 3)
    sInt.players.p1.hand = [SHIROENA, SHIROENA]
    assert(inOwnFlash(sInt, () => handleAction(sInt, "p1", { type: "activateAbility", instanceId: nestInt.instanceId, effectId: "BS40-070-e2" })) === null, "F18 対話: 起動")
    assert(nestInt.cores === 0 && sInt.players.p1.field.spirits.some((sp) => sp.cardId === SHIROENA), "F18 対話: 全コア除去＋召喚完了")
}

console.log("=== 4. BS40-RV002 暴双龍ディラノス（e1: 地竜/皇獣BP+5000 / e2: 煌臨した赤スピリットが1回だけ連続アタック） ===")
{
    // e1: 地竜/皇獣にBP+5000、非該当は+0
    const s = game("rv002-e1")
    const dy = putSpirit(s, "p1", DYLANOS, 1) // Lv1 3000 + 5000 = 8000
    const van = putSpirit(s, "p1", VANILLA, 1) // 地竜 1000 + 5000 = 6000
    const other = putSpirit(s, "p1", SHIROENA, 1) // 爪鳥 1000
    assert(effectiveBp(s, "p1", dy) === 8000, `BS40-RV002-e1: 自身8000（実際:${effectiveBp(s, "p1", dy)}）`)
    assert(effectiveBp(s, "p1", van) === 6000, `BS40-RV002-e1: 地竜6000（実際:${effectiveBp(s, "p1", van)}）`)
    assert(effectiveBp(s, "p1", other) === 1000, `BS40-RV002-e1: 非該当1000（実際:${effectiveBp(s, "p1", other)}）`)

    // e2: Lv2アタック → 赤スピリット(SD37-007)を煌臨 → バトル1終了後に続けてもう1回だけアタック（バトル2終了後は3回目なし）
    const s2 = game("rv002-e2-consec")
    const dy2 = putSpirit(s2, "p1", DYLANOS, 3) // Lv2
    s2.players.p1.hand = [SHIELD]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: dy2.instanceId }) === null, "RV002 Lv2アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: dy2.instanceId }) === null, "赤のSD37-007を煌臨")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "バトル1: ライフ受け")
    assert(s2.battle !== null && s2.battle.attackerInstanceId === dy2.instanceId, "BS40-RV002-e2: 連続アタックでバトル2が開始")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "バトル2: ライフ受け")
    assert(s2.battle === null, "BS40-RV002-e2: もう1回だけなのでバトル3は始まらない")
    assert(s2.players.p2.life === 3, `BS40-RV002-e2: 2回アタックでライフ3（実際:${s2.players.p2.life}）`)

    // e2 負例1: 緑のスピリット(BS40-031)を煌臨した場合は連続アタックしない
    const sGreen = game("rv002-e2-green")
    const dyG = putSpirit(sGreen, "p1", DYLANOS, 3)
    sGreen.players.p1.hand = [K_GREEN]
    assert(handleAction(sGreen, "p1", { type: "attack", instanceId: dyG.instanceId }) === null, "RV002アタック(緑煌臨)")
    assert(handleAction(sGreen, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sGreen, "p1", { type: "kourin", handIndex: 0, targetInstanceId: dyG.instanceId }) === null, "緑のBS40-031を煌臨")
    closeFlash(sGreen)
    assert(handleAction(sGreen, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(sGreen.battle === null && sGreen.players.p2.life === 4, "BS40-RV002-e2 負例: 緑スピリットの煌臨では連続アタックしない")

    // e2 負例2: 煌臨しない場合は連続アタックしない
    const s3 = game("rv002-e2-no-kourin")
    const dy3 = putSpirit(s3, "p1", DYLANOS, 3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: dy3.instanceId }) === null, "RV002アタック(煌臨なし)")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(s3.battle === null && s3.players.p2.life === 4, "BS40-RV002-e2 負例: 煌臨しなければ連続アタックしない")
}

console.log("=== 5. SD37-007 盾獣シールダーテル（e1: 煌臨 / e2: 煌臨元破棄で同じ状態で残る / e3: アタック時BP+4000） ===")
{
    // e1: コスト3以上に煌臨でき、コスト1には不可
    const s = game("sd37-007-e1")
    const low = putSpirit(s, "p1", VANILLA, 1)
    const okHost = putSpirit(s, "p1", DYLANOS, 2, true) // 疲労状態で配置
    s.players.p1.hand = [SHIELD]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId })) !== null, "SD37-007-e1: コスト1には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId })) === null, "SD37-007-e1: コスト5に煌臨成功")

    // e2: 相手による破壊で煌臨元1枚を破棄して同じ状態(疲労)で残る
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { cost: { min: 5 } } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === okHost.instanceId && sp.isRested === true), "SD37-007-e2: 同じ状態(疲労)で残る")
    assert((okHost.kourinOrigins?.length ?? 0) === 0, "SD37-007-e2: 煌臨元カード1枚が破棄された")
    assert(s.players.p1.trashCards.includes(DYLANOS), "SD37-007-e2: 破棄された煌臨元がトラッシュにある")

    // 同時に2体破壊されたら、1体ずつ煌臨元を破棄して残る（「すべては」）
    const sTwo = game("sd37-007-e2-two")
    putSpirit(sTwo, "p1", SHIELD, 1)
    const two = [putSpirit(sTwo, "p1", DYLANOS, 1), putSpirit(sTwo, "p1", DYLANOS, 1)]
    for (const x of two) x.kourinOrigins = [VANILLA]
    refreshLevelAsOverrides(sTwo)
    resolveAction(sTwo, "p2", null, { type: "destroy", count: 1, all: true, filter: { cost: { in: [5] } } })
    assert(two.every((x) => sTwo.players.p1.field.spirits.includes(x) && x.kourinOrigins === undefined), "SD37-007-e2: 同時に破壊された2体が、どちらも残る")

    // e2 負例: 自分の効果による破壊では残らない
    const sSelf = game("sd37-007-e2-self")
    const hSelf = putSpirit(sSelf, "p1", DYLANOS, 2)
    sSelf.players.p1.hand = [SHIELD]
    assert(inOwnFlash(sSelf, () => handleAction(sSelf, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hSelf.instanceId })) === null, "煌臨")
    destroySpirit(sSelf, "p1", hSelf.instanceId, "destroy", { sourceType: "magic", sourcePid: "p1" })
    assert(!sSelf.players.p1.field.spirits.some((sp) => sp.instanceId === hSelf.instanceId), "SD37-007-e2 負例: 自分による破壊では残らない")

    // e3: Lv2アタック時BP+4000（通常7000 → アタック中11000）
    const s3 = game("sd37-007-e3")
    const sh = putSpirit(s3, "p1", SHIELD, 2) // Lv2: 7000
    assert(effectiveBp(s3, "p1", sh) === 7000, `SD37-007-e3: 非アタック時7000（実際:${effectiveBp(s3, "p1", sh)}）`)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sh.instanceId }) === null, "アタック宣言")
    assert(effectiveBp(s3, "p1", sh) === 11000, `SD37-007-e3: アタック時11000（実際:${effectiveBp(s3, "p1", sh)}）`)
}

console.log("=== 6. SD37-008 新星砲皇エヴォル・ティーガ（e1: 召喚時BP13000以下破壊 / e2: 【煌砲撃】） ===")
{
    // e1: 召喚時にBP13000以下の相手アルティメット破壊（BP14000は残る）
    const s = game("sd37-008-e1")
    s.phase = "main"
    const oppUlt = putSpirit(s, "p2", ULT, 1) // BP6000
    const oppBig = putSpirit(s, "p2", REVOL, 3) // Lv2 BP14000
    s.players.p1.hand = [EVOL]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "SD37-008召喚")
    assert(!s.players.p2.field.ultimates.some((sp) => sp.instanceId === oppUlt.instanceId), "SD37-008-e1: BP6000の相手アルティメット破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "SD37-008-e1: BP14000は破壊されない")

    // e2: 【煌砲撃】煌臨中スピリットあり → 2枚オープン、皇獣1枚につきライフ1点＋手札へ
    const s2 = game("sd37-008-e2")
    const evol = putSpirit(s2, "p1", EVOL, 3) // Lv2
    const kourinSp = putSpirit(s2, "p1", SHIELD, 1)
    kourinSp.kourinOrigins = [DYLANOS]
    s2.players.p1.deck = [DYLANOS, RELIC, VANILLA, VANILLA] // 上から2枚: 皇獣スピリット1 + ネクサス1
    const handBefore = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: evol.instanceId }) === null, "SD37-008 Lv2アタック")
    assert(s2.players.p2.life === 4, `SD37-008-e2: 皇獣1枚でライフ4（実際:${s2.players.p2.life}）`)
    assert(s2.players.p1.hand.length === handBefore + 2, "SD37-008-e2: オープンした2枚が手札へ")

    // e2 負例: 煌臨中スピリットがいなければ不発
    const s3 = game("sd37-008-e2-no-kourin")
    const evol3 = putSpirit(s3, "p1", EVOL, 3)
    s3.players.p1.deck = [DYLANOS, DYLANOS, VANILLA]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: evol3.instanceId }) === null, "SD37-008アタック(煌臨なし)")
    assert(s3.players.p2.life === 5 && s3.players.p1.deck.length === 3, "SD37-008-e2 負例: 煌臨中がいなければ不発")
}

console.log("=== 7. SD37-010 赤の聖遺物（e1: 煌臨ドロー / e2+e3: 赤+3000 & 煌臨中+3000＝計+6000 Q24214） ===")
{
    const s = game("sd37-010")
    putNexus(s, "p1", RELIC, 1) // Lv2 (1コア)
    const host = putSpirit(s, "p1", DYLANOS, 1)
    const redNonKourin = putSpirit(s, "p1", VANILLA, 1) // 赤 1000 + 3000 = 4000
    s.players.p1.hand = [SHIELD]
    const deckBefore = s.players.p1.deck.length
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "自分アタックステップに煌臨")
    assert(s.players.p1.deck.length === deckBefore - 1, "SD37-010-e1: 煌臨で1枚ドロー")
    // host は SD37-007 Lv1(5000) + 赤3000 + 煌臨中3000 = 11000
    assert(effectiveBp(s, "p1", host) === 11000, `SD37-010-e2+e3: 赤＆煌臨中で+6000→11000（実際:${effectiveBp(s, "p1", host)}）`)
    assert(effectiveBp(s, "p1", redNonKourin) === 4000, `SD37-010-e2: 赤のみ+3000→4000（実際:${effectiveBp(s, "p1", redNonKourin)}）`)
    // メインステップでは+0
    s.phase = "main"
    assert(effectiveBp(s, "p1", host) === 5000, `SD37-010 負例: メインステップでは+0→5000（実際:${effectiveBp(s, "p1", host)}）`)
}

console.log("=== 8. SD37-X01 砲撃の神皇リボル・ティーガ・零式（e1: 皇獣＆コスト5以上煌臨 / e2・e3: 【砲撃零式】Q16844） ===")
{
    // e1 + e2: 煌臨時に【砲撃零式】→ 非皇獣の《煌臨》持ちスピリット(SD38-X01)でライフ2点（Q16844）
    const s = game("sd37-x01-kourin")
    const badHost = putSpirit(s, "p1", OOKABUTO, 1) // 殻人コスト8
    const goodHost = putSpirit(s, "p1", DYLANOS, 1) // 皇獣コスト5
    s.players.p1.hand = [REVOL]
    s.players.p1.deck = [VEIL, DYLANOS, RELIC, VANILLA] // 1枚目: 非皇獣《煌臨》持ち(2点), 2枚目: 皇獣非《煌臨》(1点), 3枚目: ネクサス(0点)
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "SD37-X01-e1: 殻人には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: goodHost.instanceId })) === null, "SD37-X01-e1: 皇獣コスト5に煌臨")
    assert(s.players.p2.life === 3, `SD37-X01-e2: 非皇獣《煌臨》持ちでライフ2点→3（実際:${s.players.p2.life}）`)
    assert(s.players.p1.hand.includes(VEIL), "SD37-X01-e2: オープンしたカードが手札へ")

    // e3: アタック時に【砲撃零式】→ 皇獣非《煌臨》(BS40-RV002)でライフ1点
    assert(handleAction(s, "p1", { type: "attack", instanceId: goodHost.instanceId }) === null, "SD37-X01アタック")
    assert(s.players.p2.life === 2, `SD37-X01-e3: 皇獣スピリットでライフ1点→2（実際:${s.players.p2.life}）`)
    assert(s.players.p1.hand.includes(DYLANOS), "SD37-X01-e3: オープンした皇獣が手札へ")

    // e3 負例: 非煌臨中では【砲撃零式】は発揮しない
    const sNo = game("sd37-x01-no-kourin")
    const plain = putSpirit(sNo, "p1", REVOL, 1)
    sNo.players.p1.deck = [VEIL, VANILLA]
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "非煌臨SD37-X01アタック")
    assert(sNo.players.p2.life === 5 && sNo.players.p1.deck.length === 2, "SD37-X01-e3 負例: 非煌臨中では不発")
}

console.log("=== 9. SD38-X01 翼龍皇ジークフリード・ヴェール（e1: コスト6以上煌臨 / e2: 煌臨中全回復 / e3+e4: 指定アタック＋終了時回復） ===")
{
    // e1 + e2: コスト6以上へ煌臨 → 煌臨中の自分スピリットすべて回復（非煌臨は疲労のまま）
    const s = game("sd38-x01")
    const lowHost = putSpirit(s, "p1", DYLANOS, 1) // コスト5
    const okHost = putSpirit(s, "p1", OOKABUTO, 3, true) // コスト8・3コア(Lv2)・疲労
    const allyKourin = putSpirit(s, "p1", SHIELD, 1, true)
    allyKourin.kourinOrigins = [DYLANOS]
    const allyPlain = putSpirit(s, "p1", VANILLA, 1, true)
    s.players.p1.hand = [VEIL]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowHost.instanceId })) !== null, "SD38-X01-e1: コスト5には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId })) === null, "SD38-X01-e1: コスト8に煌臨")
    assert(!okHost.isRested && !allyKourin.isRested, "SD38-X01-e2: 煌臨中の自分スピリットすべてが回復")
    assert(allyPlain.isRested, "SD38-X01-e2: 非煌臨スピリットは回復しない")

    // e3 + e4: 【煌臨中】Lv2で相手の疲労アルティメットを指定アタック → バトル終了時に回復
    const oppUlt = putSpirit(s, "p2", ULT, 1, true) // BP6000・疲労
    assert(handleAction(s, "p1", { type: "attack", instanceId: okHost.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "SD38-X01-e3: 疲労アルティメットを指定アタック")
    closeFlash(s)
    assert(!okHost.isRested, "SD38-X01-e4: 指定アタックのバトル終了時に回復")
    assert(!s.players.p2.field.ultimates.some((sp) => sp.instanceId === oppUlt.instanceId), "指定された相手アルティメットはBP勝ちで破壊")

    // e4 負例: 通常アタックではバトル終了時に回復しない
    assert(handleAction(s, "p1", { type: "attack", instanceId: okHost.instanceId }) === null, "SD38-X01通常アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")
    assert(okHost.isRested, "SD38-X01-e4 負例: 通常アタックでは回復しない")

    // e3 負例: 非煌臨中では指定アタックできない
    const sNo = game("sd38-x01-no-kourin")
    const plainVeil = putSpirit(sNo, "p1", VEIL, 3) // Lv2・非煌臨
    const oppSp = putSpirit(sNo, "p2", VANILLA, 1)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: plainVeil.instanceId, targetSpiritInstanceId: oppSp.instanceId }) !== null, "SD38-X01-e3 負例: 非煌臨中は指定アタック不可")
}

console.log("すべてのチェックに合格しました 🎉（part1874）")
