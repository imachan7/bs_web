// smoke パート2211（SD50-CP01 ジョニー別府・SD50-CP02 光石織姫。設計：docs/design/SD5054_PLAN_basic.md・SD50_QA.md）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { isTenshin } from "../../shared/rules/tenshin"

const CP01 = "SD50-CP01" // ジョニー別府（黄・創界神ネクサス・コスト3・創界神/星麗）
const CP02 = "SD50-CP02" // 光石織姫（黄・創界神ネクサス・コスト3・創界神/星麗）
const SEIREI_UNIFORM = "SD50-001" // ［スターライト学園制服］霧矢あおい（黄・スピリット・コスト3・星麗/詩姫/制服）
const SEIREI_COSTUME = "SD50-002" // ［天の川コズミックコーデ］霧矢あおい（黄・スピリット・コスト6・星麗/詩姫/衣装・Lv1-3）
const UNIFORM_ONLY = "BSC28-001" // ［学園制服］レイ・オーバ（黄・スピリット・コスト4・詩姫/制服/衣装）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜）
const BIG_FOE = "BS01-X01" // 龍皇ジークフリード（赤・スピリット・コスト6・高BP相手用）
const MEJED = "BS46-023" // 謎神メジェド（紫・スピリット・コスト4・destroyGrandwalker 持ち）
const HERA = "BS46-X10" // 創界神ヘラ（紫・創界神ネクサス・【神技】経由の破壊確認用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP01).name === "ジョニー別府" && getCard(CP01).nexusKind === "grandwalker", "CP01はジョニー別府")
    assert(getCard(CP02).name === "光石織姫" && getCard(CP02).nexusKind === "grandwalker", "CP02は光石織姫")
    assert(getCard(SEIREI_UNIFORM).family.includes("星麗") && getCard(SEIREI_UNIFORM).family.includes("制服"), "SD50-001は星麗かつ制服")
    assert(getCard(SEIREI_COSTUME).family.includes("星麗") && getCard(SEIREI_COSTUME).family.includes("衣装") && !getCard(SEIREI_COSTUME).family.includes("制服"), "SD50-002は星麗かつ衣装（制服なし）")
    assert(!getCard(UNIFORM_ONLY).family.includes("星麗") && getCard(UNIFORM_ONLY).family.includes("制服"), "BSC28-001は制服のみ（星麗なし）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("星麗") && !getCard(VANILLA).family.includes("衣装"), "BS01-002は非星麗・非衣装")
    assert(getCard(MEJED).name === "謎神メジェド" && getCard(MEJED).type === "spirit", "BS46-023は謎神メジェド")
    assert(getCard(HERA).name === "創界神ヘラ" && getCard(HERA).nexusKind === "grandwalker", "BS46-X10は創界神ヘラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, priorityPid: PlayerId = attackerPid): ReturnType<typeof createInstance> {
    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.phase = "attack"
    s.battle = null
    const atk = putSpirit(s, attackerPid, VANILLA, 1, false)
    const errAtk = handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(errAtk === null, `アタック宣言成功（err=${errAtk}）`)
    if (priorityPid === attackerPid) {
        const errPass = handleAction(s, defenderPid, { type: "pass" })
        assert(errPass === null, `防御側パス成功（err=${errPass}）`)
    }
    return atk
}

console.log("=== 1. SD50-CP01《神託》配置時・召喚時 ===")
{
    const s = game("cp01-oracle")
    s.players.p1.hand = [CP01, SEIREI_UNIFORM, VANILLA]
    s.players.p1.deck = [SEIREI_UNIFORM, SEIREI_COSTUME, VANILLA, VANILLA, VANILLA]
    const errPlace = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(errPlace === null, `CP01 配置成功（err=${errPlace}）`)
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === CP01)
    assert(gw !== undefined && gw.cores === 2, `CP01 配置時神託で対象2枚ぶんコア+2（実値=${gw?.cores}）`)

    // 対象スピリット（星麗＆コスト3以上）の召喚でコア+1
    const errSum = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(errSum === null, `CP01 召喚時神託の召喚成功（err=${errSum}）`)
    assert(gw!.cores === 3, `CP01 召喚時神託でコア+1（実値=${gw?.cores}）`)

    // 対象外スピリット（地竜・コスト1）では増えない
    const errNon = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(errNon === null, `非対象召喚成功（err=${errNon}）`)
    assert(gw!.cores === 3, `非対象召喚では神託コアが増えない（実値=${gw?.cores}）`)
}

console.log("=== 2. SD50-CP01-e1【神域】動く（星麗＆制服・手札5枚・効果召喚） ===")
{
    // 2a. 召喚時に手札がちょうど5枚（召喚前6枚→召喚で5枚）→ 1枚ドローして6枚
    const s = game("cp01-e1-hand5")
    putGw(s, "p1", CP01, 0) // Lv1
    s.players.p1.hand = [SEIREI_UNIFORM, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CP01-e1 手札5枚境界での召喚成功（err=${err}）`)
    assert(s.players.p1.hand.length === 6, `CP01-e1 手札5枚以下なので1枚ドローして手札6枚（実値=${s.players.p1.hand.length}）`)

    // 2b. 効果で召喚したときも働く
    const sEff = game("cp01-e1-effect-summon")
    putGw(sEff, "p1", CP01, 0)
    sEff.players.p1.hand = [SEIREI_UNIFORM, VANILLA, VANILLA]
    resolveAction(sEff, "p1", null, {
        type: "moveCards",
        from: "hand",
        dest: "summon",
        pay: "free",
        count: 1,
        pick: { cardType: "spirit", family: "星麗" },
    })
    assert(sEff.players.p1.field.spirits.some((sp) => sp.cardId === SEIREI_UNIFORM), "CP01-e1 効果で星麗＆制服を召喚できた")
    assert(sEff.players.p1.hand.length === 3, `CP01-e1 効果召喚でも1枚ドロー（2→3、実値=${sEff.players.p1.hand.length}）`)
}

console.log("=== 3. SD50-CP01-e1【神域】動かない（手札6枚・片方だけ・2つ配置で重複しない） ===")
{
    // 3a. 召喚時に手札6枚（召喚前7枚→召喚で6枚）→ ドローしない
    const s6 = game("cp01-e1-hand6")
    putGw(s6, "p1", CP01, 0)
    s6.players.p1.hand = [SEIREI_UNIFORM, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err6 = handleAction(s6, "p1", { type: "summon", handIndex: 0 })
    assert(err6 === null, `CP01-e1 手札6枚での召喚成功（err=${err6}）`)
    assert(s6.players.p1.hand.length === 6, `CP01-e1 手札6枚なのでドローしない（実値=${s6.players.p1.hand.length}）`)

    // 3b. 片方だけ（星麗のみ・制服なし）→ ドローしない（Q24246）
    const sOnlySeirei = game("cp01-e1-seirei-only")
    putGw(sOnlySeirei, "p1", CP01, 0)
    sOnlySeirei.players.p1.hand = [SEIREI_COSTUME]
    const errS = handleAction(sOnlySeirei, "p1", { type: "summon", handIndex: 0 })
    assert(errS === null, `星麗のみ召喚成功（err=${errS}）`)
    // SD50-002 は召喚時2ドローを持つので、CP01-e1 が重なれば3枚になるはず → 2枚のままなら CP01-e1 不発
    assert(sOnlySeirei.players.p1.hand.length === 2, `CP01-e1 星麗のみではドローしない（召喚時2ドローのみ、実値=${sOnlySeirei.players.p1.hand.length}）`)

    // 3c. 片方だけ（制服のみ・星麗なし）→ ドローしない（Q24246）
    const sOnlyUniform = game("cp01-e1-uniform-only")
    putGw(sOnlyUniform, "p1", CP01, 0)
    sOnlyUniform.players.p1.hand = [UNIFORM_ONLY]
    const errU = handleAction(sOnlyUniform, "p1", { type: "summon", handIndex: 0 })
    assert(errU === null, `制服のみ召喚成功（err=${errU}）`)
    // BSC28-001 は召喚時1ドローを持つので、CP01-e1 が重なれば2枚になるはず → 1枚のままなら CP01-e1 不発
    assert(sOnlyUniform.players.p1.hand.length === 1, `CP01-e1 制服のみではドローしない（召喚時1ドローのみ、実値=${sOnlyUniform.players.p1.hand.length}）`)

    // 3d. ジョニー別府が2つあっても重複しない（1枚だけドロー）
    const sDup = game("cp01-e1-unique")
    putGw(sDup, "p1", CP01, 0)
    putGw(sDup, "p1", CP01, 0)
    sDup.players.p1.hand = [SEIREI_UNIFORM, VANILLA]
    const errDup = handleAction(sDup, "p1", { type: "summon", handIndex: 0 })
    assert(errDup === null, `CP01 2枚場での召喚成功（err=${errDup}）`)
    assert(sDup.players.p1.hand.length === 2, `CP01-e1 2つあっても重複せず1枚のみドロー（1→2、実値=${sDup.players.p1.hand.length}）`)
}

console.log("=== 4. SD50-CP01-e2【神技：2】Lv+1（2回でLv+2・絞り込み・対話選択・不可条件） ===")
{
    // 4a. Lv1 の星麗スピリットに2回使うと Lv2 → Lv3 になる（Q24245）
    const s = game("cp01-e2-stack")
    const gw = putGw(s, "p1", CP01, 6) // Lv2（2回払ってもLv2維持）
    const sp = putSpirit(s, "p1", SEIREI_COSTUME, 1) // Lv1(BP5000), Lv2(BP7000), Lv3(BP11000)
    const nonSeirei = putSpirit(s, "p1", BIG_FOE, 5) // 非星麗の高BPスピリット（絞り込みが効かないと自動選択でこちらが選ばれる）
    assert(currentLevel(sp).level === 1, "開始時はLv1")

    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD50-CP01-e2" })
    assert(err1 === null, `CP01-e2 1回目成功（err=${err1}）`)
    assert(currentLevel(sp).level === 2 && effectiveBp(s, "p1", sp) === 7000, `CP01-e2 1回目で星麗がLv2になる（Lv=${currentLevel(sp).level}）`)
    assert(gw.cores === 4, `CP01-e2 1回目でコア2個ボイドへ（残=${gw.cores}）`)

    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD50-CP01-e2" })
    assert(err2 === null, `CP01-e2 2回目成功（err=${err2}）`)
    assert(currentLevel(sp).level === 3 && effectiveBp(s, "p1", sp) === 11000, `CP01-e2 2回目で星麗がLv3になる（Q24245、Lv=${currentLevel(sp).level}）`)
    assert(gw.cores === 2, `CP01-e2 2回目でさらにコア2個ボイドへ（残=${gw.cores}）`)
    assert(currentLevel(nonSeirei).level === 3, "非星麗の高BPスピリットには影響なし")

    // 4b. 対話選択：星麗2体＋非星麗1体 → 候補に星麗2体だけが出て非星麗は出ない
    const sInt = game("cp01-e2-interactive", true)
    const gwInt = putGw(sInt, "p1", CP01, 4)
    const spA = putSpirit(sInt, "p1", SEIREI_UNIFORM, 1)
    const spB = putSpirit(sInt, "p1", SEIREI_COSTUME, 1)
    const nonInt = putSpirit(sInt, "p1", BIG_FOE, 1)
    const errInt = handleAction(sInt, "p1", { type: "activateAbility", instanceId: gwInt.instanceId, effectId: "SD50-CP01-e2" })
    assert(errInt === null, `CP01-e2 対話起動成功（err=${errInt}）`)
    assert(sInt.pendingChoice !== null, "CP01-e2 候補2体で選択待ちになる")
    assert(
        sInt.pendingChoice!.candidates.includes(spA.instanceId) &&
            sInt.pendingChoice!.candidates.includes(spB.instanceId) &&
            !sInt.pendingChoice!.candidates.includes(nonInt.instanceId),
        "CP01-e2 選択候補は星麗のみで非星麗は含まれない",
    )
    const errPick = handleAction(sInt, "p1", { type: "resolveChoice", instanceId: spB.instanceId })
    assert(errPick === null, `CP01-e2 対話選択回答成功（err=${errPick}）`)
    assert(currentLevel(spB).level === 2 && currentLevel(spA).level === 1, "CP01-e2 選んだ星麗だけLv2になる")

    // 4c. 動かない：星麗スピリットが1体もいない（非星麗のみ）
    const sNoMatch = game("cp01-e2-nomatch")
    const gwNo = putGw(sNoMatch, "p1", CP01, 4)
    const onlyVanilla = putSpirit(sNoMatch, "p1", VANILLA, 1)
    const errNo = handleAction(sNoMatch, "p1", { type: "activateAbility", instanceId: gwNo.instanceId, effectId: "SD50-CP01-e2" })
    assert(errNo !== null, "CP01-e2 星麗がいなければ起動できない")
    assert(currentLevel(onlyVanilla).level === 1 && gwNo.cores === 4, "CP01-e2 不成立で非星麗Lvもコアも変わらない")

    // 4d. 動かない：Lv1（コア1個）やアタックステップでは使えない
    const sLv1 = game("cp01-e2-lv1")
    const gwLv1 = putGw(sLv1, "p1", CP01, 1)
    putSpirit(sLv1, "p1", SEIREI_COSTUME, 1)
    assert(handleAction(sLv1, "p1", { type: "activateAbility", instanceId: gwLv1.instanceId, effectId: "SD50-CP01-e2" }) !== null, "CP01-e2 Lv1では使えない")

    const sAtk = game("cp01-e2-atk")
    const gwAtk = putGw(sAtk, "p1", CP01, 4)
    putSpirit(sAtk, "p1", SEIREI_COSTUME, 1)
    enterAttackFlash(sAtk, "p1")
    assert(handleAction(sAtk, "p1", { type: "activateAbility", instanceId: gwAtk.instanceId, effectId: "SD50-CP01-e2" }) !== null, "CP01-e2 アタックステップでは使えない")
}

console.log("=== 5. SD50-CP02-e1【転神：5】回復＋転神・ゲーム中1回（同名2つ・相手先使用・逆ステップ） ===")
{
    // 5a. 動く：自分のアタックステップのフラッシュで、星麗すべて回復＋BP3000転神（非星麗は回復しない）
    const s = game("cp02-e1-basic")
    const gw = putGw(s, "p1", CP02, 5)
    const s1 = putSpirit(s, "p1", SEIREI_UNIFORM, 1, true)
    const s2 = putSpirit(s, "p1", SEIREI_COSTUME, 1, true)
    const non = putSpirit(s, "p1", VANILLA, 1, true)
    enterAttackFlash(s, "p1")

    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD50-CP02-e1" })
    assert(err === null, `CP02-e1 【転神：5】発揮成功（err=${err}）`)
    assert(gw.cores === 0, `CP02-e1 コア5個がボイドに置かれた（残=${gw.cores}）`)
    assert(!s1.isRested && !s2.isRested, "CP02-e1 系統：「星麗」の自分のスピリットすべてが回復した")
    assert(non.isRested, "CP02-e1 非星麗のスピリットは回復しない")
    assert(isTenshin(gw) && effectiveBp(s, "p1", gw) === 3000, `CP02-e1 BP3000のスピリットとしても扱う（BP=${effectiveBp(s, "p1", gw)}）`)

    // 5b. 動く：疲労している星麗スピリットが1体もいなくても【転神：5】は使える
    const sEmpty = game("cp02-e1-no-rested")
    const gwEmpty = putGw(sEmpty, "p1", CP02, 5)
    enterAttackFlash(sEmpty, "p1")
    const errEmpty = handleAction(sEmpty, "p1", { type: "activateAbility", instanceId: gwEmpty.instanceId, effectId: "SD50-CP02-e1" })
    assert(errEmpty === null && isTenshin(gwEmpty), `CP02-e1 回復対象がいなくても転神できる（err=${errEmpty}）`)

    // 5c. 動かない：光石織姫が2つあっても、1つ目で使った後は2つ目で使えない（Q24249）
    const sTwo = game("cp02-e1-two")
    const gwA = putGw(sTwo, "p1", CP02, 5)
    const gwB = putGw(sTwo, "p1", CP02, 5)
    enterAttackFlash(sTwo, "p1")
    assert(handleAction(sTwo, "p1", { type: "activateAbility", instanceId: gwA.instanceId, effectId: "SD50-CP02-e1" }) === null, "1つ目の光石織姫は転神できる")
    assert(handleAction(sTwo, "p2", { type: "pass" }) === null, "p2 パスで優先権を戻す")
    assert(handleAction(sTwo, "p1", { type: "activateAbility", instanceId: gwB.instanceId, effectId: "SD50-CP02-e1" }) !== null, "2つ目の光石織姫はゲーム中1回のため転神できない（Q24249）")

    // 5d. 動く：相手が先に光石織姫の【転神：5】を使った後でも、自分は1回使える（Q24250）
    const sOppFirst = game("cp02-e1-opp-first")
    const p1Gw = putGw(sOppFirst, "p1", CP02, 5)
    const p2Gw = putGw(sOppFirst, "p2", CP02, 5)
    enterAttackFlash(sOppFirst, "p2")
    assert(handleAction(sOppFirst, "p2", { type: "activateAbility", instanceId: p2Gw.instanceId, effectId: "SD50-CP02-e1" }) === null, "相手（p2）が先に光石織姫を転神")
    enterAttackFlash(sOppFirst, "p1")
    assert(handleAction(sOppFirst, "p1", { type: "activateAbility", instanceId: p1Gw.instanceId, effectId: "SD50-CP02-e1" }) === null, "相手が先に使っても自分（p1）は1回転神できる（Q24250）")
    assert(isTenshin(p1Gw), "自分（p1）の光石織姫が転神状態になった")

    // 5e. 動かない：相手のアタックステップ・メインステップでは使えない
    const sOppStep = game("cp02-e1-opp-step")
    const gwOppStep = putGw(sOppStep, "p1", CP02, 5)
    enterAttackFlash(sOppStep, "p2", "p1")
    assert(handleAction(sOppStep, "p1", { type: "activateAbility", instanceId: gwOppStep.instanceId, effectId: "SD50-CP02-e1" }) !== null, "CP02-e1 相手のアタックステップでは使えない")

    const sMain = game("cp02-e1-main")
    const gwMain = putGw(sMain, "p1", CP02, 5)
    assert(handleAction(sMain, "p1", { type: "activateAbility", instanceId: gwMain.instanceId, effectId: "SD50-CP02-e1" }) !== null, "CP02-e1 メインステップでは使えない")
}

console.log("=== 6. SD50-CP02【転神】「創界神ネクサス以外では破壊されない」3場面＋自分の非創界神効果 ===")
{
    // 6a. BPを比べての破壊を防ぐ（BP3000 の転神光石織姫 vs BP5000 以上の相手スピリット）
    const sBp = game("cp02-bp-guard")
    const gw = putGw(sBp, "p1", CP02, 5)
    const foe = putSpirit(sBp, "p2", SEIREI_COSTUME, 1) // BP5000 > BP3000
    enterAttackFlash(sBp, "p1")
    assert(handleAction(sBp, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD50-CP02-e1" }) === null, "転神成功")
    assert(handleAction(sBp, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(sBp, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(sBp, "p2", { type: "takeLife" }) === null, "1回目アタックをライフで受けてバトル終了")
    assert(handleAction(sBp, "p1", { type: "attack", instanceId: gw.instanceId }) === null, "転神光石織姫でアタック")
    assert(handleAction(sBp, "p2", { type: "pass" }) === null, "アタック後フラッシュ p2 パス")
    assert(handleAction(sBp, "p1", { type: "pass" }) === null, "アタック後フラッシュ p1 パス")
    assert(handleAction(sBp, "p2", { type: "block", instanceId: foe.instanceId }) === null, "BP5000の相手スピリットでブロック")
    assert(handleAction(sBp, "p2", { type: "pass" }) === null, "ブロック後フラッシュ p2 パス")
    assert(handleAction(sBp, "p1", { type: "pass" }) === null, "ブロック後フラッシュ p1 パス")
    assert(sBp.battle === null, "BP比べのバトルが終了した")
    assert(sBp.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "BP比べで負けても転神中の光石織姫は破壊されず場に残る")

    // 6b. 相手の効果（スピリット：謎神メジェド）での破壊を防ぐ
    const sOppEff = game("cp02-opp-eff-guard")
    const gwKeep = putGw(sOppEff, "p1", CP02, 0)
    const gwTenshin = putGw(sOppEff, "p1", CP02, 5)
    enterAttackFlash(sOppEff, "p1")
    assert(handleAction(sOppEff, "p1", { type: "activateAbility", instanceId: gwTenshin.instanceId, effectId: "SD50-CP02-e1" }) === null, "転神成功")
    // 先頭が gwKeep なので keepPerName: 1 で gwTenshin が破壊対象になる
    const oppMejed = putSpirit(sOppEff, "p2", MEJED, 1)
    const mejedAction = { type: "destroyGrandwalker" as const, side: "any" as const, keepPerName: 1, optional: false }
    resolveAction(sOppEff, "p2", oppMejed, mejedAction, undefined, ["purple"], "spirit", undefined, undefined, MEJED, undefined, undefined, oppMejed.instanceId)
    assert(sOppEff.players.p1.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "相手のスピリット効果（謎神メジェド）では転神中の光石織姫は破壊されない")

    // 6c. 自分のカードの効果でも、創界神ネクサスでなければ破壊されない
    const ownMejed = putSpirit(sOppEff, "p1", MEJED, 1)
    resolveAction(sOppEff, "p1", ownMejed, mejedAction, undefined, ["purple"], "spirit", undefined, undefined, MEJED, undefined, undefined, ownMejed.instanceId)
    assert(sOppEff.players.p1.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "自分のスピリット効果（謎神メジェド）でも転神中の光石織姫は破壊されない")

    // 6d. 創界神ネクサスの効果（創界神ヘラの【神技】経由）では破壊される
    const hera = putGw(sOppEff, "p2", HERA, 4)
    sOppEff.players.p2.hand.push(MEJED)
    resolveAction(
        sOppEff,
        "p2",
        hera,
        { type: "discardAndFireSummonAsSkill", pick: { cardType: "spirit", family: "呪鬼" } },
        undefined,
        [],
        "nexus",
        undefined,
        undefined,
        HERA,
        undefined,
        undefined,
        hera.instanceId,
        "grandwalkerSkill",
    )
    assert(!sOppEff.players.p1.field.grandwalkers.some((g) => g.instanceId === gwTenshin.instanceId), "創界神ネクサスの効果では転神中の光石織姫が破壊される")
    assert(sOppEff.players.p1.field.grandwalkers.some((g) => g.instanceId === gwKeep.instanceId), "残した側の光石織姫は場にある")
}

console.log("=== 7. SD50-CP02-e2【神技：2】Lv2『相手のアタックステップ』衣装回復・不可条件 ===")
{
    // 7a. 動く：相手のアタックステップのフラッシュで、Lv2のコア2個をボイドに置き、衣装スピリット1体を回復
    const s = game("cp02-e2-basic")
    const gw = putGw(s, "p1", CP02, 2) // Lv2
    const costumeSp = putSpirit(s, "p1", SEIREI_COSTUME, 1, true)
    const nonCostumeSp = putSpirit(s, "p1", SEIREI_UNIFORM, 1, true)
    enterAttackFlash(s, "p2", "p1")

    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD50-CP02-e2" })
    assert(err === null, `CP02-e2 相手アタックステップで発揮成功（err=${err}）`)
    assert(gw.cores === 0, `CP02-e2 コア2個がボイドへ（残=${gw.cores}）`)
    assert(!costumeSp.isRested, "CP02-e2 系統：「衣装」を持つ自分のスピリットが回復した")
    assert(nonCostumeSp.isRested, "CP02-e2 衣装を持たないスピリットは回復しない")

    // 7b. 動かない：系統：「衣装」を持つスピリットが場にいない（非衣装のみ）
    const sNo = game("cp02-e2-nomatch")
    const gwNo = putGw(sNo, "p1", CP02, 2)
    putSpirit(sNo, "p1", SEIREI_UNIFORM, 1, true)
    enterAttackFlash(sNo, "p2", "p1")
    assert(handleAction(sNo, "p1", { type: "activateAbility", instanceId: gwNo.instanceId, effectId: "SD50-CP02-e2" }) !== null, "CP02-e2 衣装スピリットがいなければ使えない")

    // 7c. 動かない：Lv1（コア1個）では使えない
    const sLv1 = game("cp02-e2-lv1")
    const gwLv1 = putGw(sLv1, "p1", CP02, 1)
    putSpirit(sLv1, "p1", SEIREI_COSTUME, 1, true)
    enterAttackFlash(sLv1, "p2", "p1")
    assert(handleAction(sLv1, "p1", { type: "activateAbility", instanceId: gwLv1.instanceId, effectId: "SD50-CP02-e2" }) !== null, "CP02-e2 Lv1では使えない")

    // 7d. 動かない：自分のアタックステップでは使えない
    const sOwnAtk = game("cp02-e2-own-atk")
    const gwOwnAtk = putGw(sOwnAtk, "p1", CP02, 2)
    putSpirit(sOwnAtk, "p1", SEIREI_COSTUME, 1, true)
    enterAttackFlash(sOwnAtk, "p1")
    assert(handleAction(sOwnAtk, "p1", { type: "activateAbility", instanceId: gwOwnAtk.instanceId, effectId: "SD50-CP02-e2" }) !== null, "CP02-e2 自分のアタックステップでは使えない")
}

console.log("すべてのチェックに合格しました 🎉（part2211）")
