// smoke パート2172（SD52-u05：F5054-4【換装】・F5054-5・F5054-7・SD52-001/006/007/008 の全エントリ）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { activatableAbilities } from "../../shared/rules/activation"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { bravesOf } from "../../shared/rules/level"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { summonModesFor } from "../../shared/rules/summonModes"

const SKYGRASPER = "SD52-001" // スカイグラスパー（白・スピリット・コスト3）
const AILE = "SD52-006"       // エールストライクガンダム（白・スピリット・コスト5）
const SWORD = "SD52-007"      // ソードストライクガンダム（白・スピリット・コスト5）
const LAUNCHER = "SD52-008"   // ランチャーストライクガンダム（白・スピリット・コスト5）

const STRIKE = "SD52-005"     // ストライクガンダム（白・スピリット・コスト4）
const DUEL = "SD52-002"       // デュエルガンダム（白・スピリット・コスト3・系統MS）
const ARCHANGEL = "SD52-014"  // アークエンジェル（白・ネクサス・コスト4・系統母艦・【弾幕：コスト5以下】）
const FREEDOM = "SD52-X02"    // フリーダムガンダム（白・スピリット・コスト7・Lv2 BP12000）
const VANILLA = "BS01-002"    // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BRAVE4 = "BS10-065"     // ヘッジボルグ（紫・ブレイヴ・コスト4・合体条件コスト4以上）
const NO_BOUNCE = "BS16-012"  // 紫・スピリット（自分のアタックステップ中スピリットすべて手札に戻らない）
const COST4_MAGIC = "BS01-146" // ドリームリボン（白・マジック・コスト4・フラッシュ1体手札戻し）

function canActivateAbility(s: GameState, pid: PlayerId, instanceId: string, effectId: string): boolean {
    const f = s.players[pid].field
    const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === instanceId)
    if (!inst) return false
    return activatableAbilities(s, pid, inst).some((a) => a.effectId === effectId)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SKYGRASPER).name === "スカイグラスパー" && getCard(SKYGRASPER).cost === 3 && getCard(SKYGRASPER).effects.length === 3, "SD52-001")
    assert(getCard(AILE).name === "エールストライクガンダム" && getCard(AILE).cost === 5 && getCard(AILE).effects.length === 3, "SD52-006")
    assert(getCard(SWORD).name === "ソードストライクガンダム" && getCard(SWORD).cost === 5 && getCard(SWORD).effects.length === 3, "SD52-007")
    assert(getCard(LAUNCHER).name === "ランチャーストライクガンダム" && getCard(LAUNCHER).cost === 5 && getCard(LAUNCHER).effects.length === 3, "SD52-008")
    assert(getCard(STRIKE).name === "ストライクガンダム" && getCard(STRIKE).cost === 4, "SD52-005")
    assert(getCard(ARCHANGEL).name === "アークエンジェル" && getCard(ARCHANGEL).family.includes("母艦"), "SD52-014")
    assert(getCard(FREEDOM).name === "フリーダムガンダム" && getCard(FREEDOM).cost === 7, "SD52-X02")
    assert(getCard(BRAVE4).name === "ヘッジボルグ" && getCard(BRAVE4).type === "brave", "BS10-065")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttack(s: GameState): void {
    const err = handleAction(s, s.turnPlayer, { type: "nextPhase" })
    assert(err === null && s.phase === "attack", `アタックステップへ進める (${err})`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice && !s.winner; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass (${err})`)
    }
}

console.log("=== 1. F5054-4【換装】: アタック時・ブロック時・名前不一致 ===")
{
    // 1a: アタック時に回復状態で入れ替わり、アタックしたままバトルが続く
    const s = game("kansou-attack")
    const strike = putSpirit(s, "p1", STRIKE, 2)
    s.players.p1.hand = [AILE]
    toAttack(s)
    const err = handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId })
    assert(err === null, `アタック宣言が通る (${err})`)
    assert(strike.cardId === AILE, "エールストライクガンダムに入れ替わった")
    assert(!strike.isRested, "回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(STRIKE) && !s.players.p1.hand.includes(AILE), "元のストライクガンダムが手札に戻った")
    assert(s.battle !== null && s.battle.attackerInstanceId === strike.instanceId, "アタックしたままバトルが続く")

    // 1b: ブロック時に回復状態で入れ替わり、ブロックしたままバトルが続く（相手ターンでもカウント）
    const s2 = game("kansou-block")
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    const blk = putSpirit(s2, "p2", STRIKE, 2)
    s2.players.p2.hand = [SWORD]
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    closeFlash(s2)
    const bErr = handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId })
    assert(bErr === null, `ブロック宣言が通る (${bErr})`)
    assert(blk.cardId === SWORD, "ブロック時にソードストライクガンダムに入れ替わった")
    assert(!blk.isRested, "ブロック時も回復状態で入れ替わった")
    assert(s2.players.p2.hand.includes(STRIKE) && !s2.players.p2.hand.includes(SWORD), "元のストライクガンダムが手札に戻った")
    assert(s2.battle !== null && s2.battle.blockerInstanceId === blk.instanceId, "ブロックしたままバトルが続く")
    assert(s2.handSwapKeywordUsedThisTurn?.p2?.kansou === 1, "相手ターンのブロックでも1回と数える")

    // 1c: 名前が合わないスピリットでは出ない
    const s3 = game("kansou-name-mismatch", true)
    const nonStrike = putSpirit(s3, "p1", DUEL, 1)
    s3.players.p1.hand = [AILE]
    toAttack(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: nonStrike.instanceId }) === null, "デュエルアタック")
    assert(s3.pendingChoice === null, "名前が合わないスピリットでは【換装】の選択が出ない")
    assert(nonStrike.cardId === DUEL, "入れ替わっていない")
}

console.log("=== 2. F5054-4【換装】: 対話ありで2枚から選ぶ／断れる ===")
{
    // 2a: 2枚あるとき2番目を選べる
    const s = game("kansou-choose-two", true)
    const strike = putSpirit(s, "p1", STRIKE, 2)
    s.players.p1.hand = [AILE, SWORD]
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "アタック宣言")
    // ストライクの onAttack（コア+1）と【換装】の解決順選択が出る場合があるので、換装を選ぶ
    if (s.pendingChoice?.kind === "option" && (s.pendingChoice.options ?? []).some((o) => o.includes("換装"))) {
        const opts = s.pendingChoice.options ?? []
        const idx = opts.findIndex((o) => o.includes("換装"))
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opts[idx]! }) === null, "換装を先に選ぶ")
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "入れ替えるカード選択待ちになった")
    const cardOpts = s.pendingChoice!.options ?? []
    assert(cardOpts.length === 3, "2枚＋入れ替えないの3択")
    const pickSword = cardOpts.find((o) => o.includes("ソードストライクガンダム"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: pickSword }) === null, "ソードストライクガンダムを選ぶ")
    assert(strike.cardId === SWORD, "選んだソードストライクガンダムと入れ替わった")
    assert(!strike.isRested, "回復状態になった")

    // 2b: 断れる（使わない選択）
    const s2 = game("kansou-decline", true)
    const strike2 = putSpirit(s2, "p1", STRIKE, 2)
    s2.players.p1.hand = [AILE]
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: strike2.instanceId }) === null, "アタック宣言")
    if (s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options ?? []).some((o) => o.includes("換装"))) {
        const opts2 = s2.pendingChoice.options ?? []
        const idx = opts2.findIndex((o) => o.includes("換装"))
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: opts2[idx]! }) === null, "換装を先に選ぶ")
    }
    assert(s2.pendingChoice !== null && (s2.pendingChoice.options ?? []).includes("入れ替えない"), "断る選択肢がある")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "入れ替えない" }) === null, "入れ替えないを選ぶ")
    assert(strike2.cardId === STRIKE && strike2.isRested, "断ったので元のスピリットのまま疲労している")
    assert((s2.handSwapKeywordUsedThisTurn?.p1?.kansou ?? 0) === 0, "断ったのでターン1回の枠を消費していない")
}

console.log("=== 3. F5054-4【換装】: 同ターン2回目は別名でも不可／次ターンは再使用可 ===")
{
    const s = game("kansou-once-per-turn")
    const strike = putSpirit(s, "p1", STRIKE, 2)
    s.players.p1.hand = [AILE, LAUNCHER]
    toAttack(s)
    // 1回目アタック：AILE と換装して回復
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "1回目アタック")
    assert(strike.cardId === AILE && !strike.isRested, "1回目はエールストライクガンダムと入れ替わり回復")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバトル終了")

    // 2回目アタック（回復したエールストライクガンダム。カード名に「ストライクガンダム」を含む）
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "2回目アタック")
    assert(strike.cardId === AILE && strike.isRested, "別名のランチャーストライクガンダムが手札にあっても同ターン2回目は入れ替わらない（Q1220）")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2回目バトル終了")

    // ターン終了 → p2ターン終了 → 次のp1ターンで再び使える
    endTurn(s)
    endTurn(s)
    assert((s.handSwapKeywordUsedThisTurn?.p1?.kansou ?? 0) === 0, "次ターンで回数リセット")
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "次ターンアタック")
    assert(strike.cardId === LAUNCHER && !strike.isRested, "次のターンは再び【換装】できる")
}

console.log("=== 4. F5054-4【換装】: コア・ブレイヴ引き継ぎ／手札に戻らないスピリットは不可 ===")
{
    // 4a: コアとブレイヴを引き継ぎ、回復状態になる（Q1221・Q1225・Q1231）
    const s = game("kansou-cores-brave")
    const strike = putSpirit(s, "p1", STRIKE, 4)
    const brave = createInstance(BRAVE4, s.turn, 0)
    attachBrave(s, "p1", strike, brave)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [LAUNCHER]
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "合体ストライクアタック")
    assert(strike.cardId === LAUNCHER, "ランチャーストライクガンダムに入れ替わった")
    // ストライクの onAttack（コア+1）も同時解決されるのでコアは 4 + 1 = 5（元の4個を引き継いでいる）
    assert(strike.cores >= 4, `コアを引き継いでいる (cores=${strike.cores})`)
    assert(bravesOf(s.players.p1, strike).some((b) => b.instanceId === brave.instanceId), "ブレイヴが合体したまま引き継がれた")
    assert(!strike.isRested, "合体スピリットも回復状態になる（Q1231）")

    // 4b: 「効果で手札に戻らない」スピリットとは入れ替えられない（Q1228）
    const s2 = game("kansou-cant-bounce")
    putSpirit(s2, "p1", NO_BOUNCE, 1) // 自分のアタックステップ中、スピリットすべて手札に戻らない
    const strike2 = putSpirit(s2, "p1", STRIKE, 2)
    s2.players.p1.hand = [AILE]
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: strike2.instanceId }) === null, "cantBounce下アタック")
    assert(strike2.cardId === STRIKE, "「手札に戻らない」スピリットとは入れ替えられない（Q1228）")
    assert(s2.players.p1.hand.includes(AILE), "手札の換装カードはそのまま")
}

console.log("=== 5. F5054-5 (SD52-001-2): 上限2回・場離れ持続・2体召喚でも3回目不可 ===")
{
    const s = game("sd52-001-limit2")
    putNexus(s, "p1", ARCHANGEL, 1)
    const strike = putSpirit(s, "p1", STRIKE, 2)
    s.players.p1.hand = [SKYGRASPER, SKYGRASPER, AILE, SWORD, LAUNCHER]
    toAttack(s)

    // 1回目アタック：AILE と換装（1回目）
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "1回目アタック")
    assert(strike.cardId === AILE, "1回目の換装でエールへ")

    // フラッシュで SD52-001 を1体目召喚 → 破壊して場から離す
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const sErr = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD52-001-e1" },
        cores: 1,
    })
    assert(sErr === null, `SD52-001 1体目のフラッシュ召喚が通る (${sErr})`)
    const sky1 = s.players.p1.field.spirits.find((x) => x.cardId === SKYGRASPER)!
    assert(sky1 !== undefined, "SD52-001 が場に出た")
    assert(s.handSwapKeywordLimitThisTurn?.p1?.kansou === 2, "換装上限が2になった")

    // 2体目も召喚しても上限は2のまま（Q17130）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const sErr2 = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD52-001-e1" },
        cores: 1,
    })
    assert(sErr2 === null, `SD52-001 2体目のフラッシュ召喚が通る (${sErr2})`)
    assert(s.handSwapKeywordLimitThisTurn?.p1?.kansou === 2, "2回発揮しても合計2回まで（Q17130）")

    // 召喚した SD52-001 をすべて場から離す（破壊）→ それでも上限2は持続する（Q17129）
    for (const sk of s.players.p1.field.spirits.filter((x) => x.cardId === SKYGRASPER)) {
        destroySpirit(s, "p1", sk.instanceId)
    }
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === SKYGRASPER), "SD52-001 が場を離れた")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目バトル終了")

    // 2回目アタック：SWORD と換装できる（2回目）
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "2回目アタック")
    assert(strike.cardId === SWORD && !strike.isRested, "SD52-001 が場を離れていても2回目の【換装】が使える（Q17129）")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2回目バトル終了")

    // 3回目アタック：手札に LAUNCHER があっても3回目は使えない（Q17130）
    assert(handleAction(s, "p1", { type: "attack", instanceId: strike.instanceId }) === null, "3回目アタック")
    assert(strike.cardId === SWORD && strike.isRested, "2体召喚しても3回目の【換装】は使えない（Q17130）")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "3回目バトル終了")

    // ターン終了後は上限1回に戻る
    endTurn(s)
    assert(s.handSwapKeywordLimitThisTurn === undefined, "次のターンには持ち越さない")
}

console.log("=== 6. F5054-7 (SD52-001-1): 母艦ネクサス有無・メインステップ・画面とサーバー共通判定 ===")
{
    // 6a: 母艦ネクサスあり・相手アタックステップのフラッシュで召喚できる（画面ボタン・サーバー一致）
    const s = game("sd52-001-opp-attack")
    putNexus(s, "p2", ARCHANGEL, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [SKYGRASPER]
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    const opts = handUsageOptions(s, "p2", 0)
    assert(opts.some((o) => o.action.type === "summon" && o.action.mode?.kind === "flashSummon"), "相手アタックステップで画面ボタンにフラッシュ召喚が出る")
    const err = handleAction(s, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD52-001-e1" },
        cores: 1,
    })
    assert(err === null, `母艦ネクサスあり・相手アタックステップで召喚できる (${err})`)

    // 6b: 母艦ネクサス無しでは相手アタックステップで召喚できない（画面ボタン・サーバー一致）
    const s2 = game("sd52-001-no-bokan")
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p2.hand = [SKYGRASPER]
    toAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "p1アタック")
    const opts2 = handUsageOptions(s2, "p2", 0)
    assert(!opts2.some((o) => o.action.type === "summon" && o.action.mode?.kind === "flashSummon"), "母艦ネクサス無しでは画面ボタンに出ない")
    const err2 = handleAction(s2, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD52-001-e1" },
        cores: 1,
    })
    assert(err2 !== null, "母艦ネクサス無しではサーバーでも拒否される")

    // 6c: 母艦ネクサスありでもメインステップでは flashSummon 方式では出ない
    const s3 = game("sd52-001-main-step")
    putNexus(s3, "p1", ARCHANGEL, 1)
    s3.players.p1.hand = [SKYGRASPER]
    const modes = summonModesFor(s3, "p1", SKYGRASPER)
    assert(!modes.some((m) => m.mode.kind === "flashSummon"), "メインステップでは flashSummon 方式は出ない")
    const err3 = handleAction(s3, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "SD52-001-e1" },
        cores: 1,
    })
    assert(err3 !== null, "メインステップで flashSummon モードは拒否される")
}

console.log("=== 7. SD52-001-e2a/e2b: 召喚時・破壊時コアブースト（MS/母艦のみ） ===")
{
    // 7a: 対象あり（母艦ネクサス）で召喚時+1・破壊時+1
    const s = game("sd52-001-cores")
    const ark = putNexus(s, "p1", ARCHANGEL, 1)
    s.players.p1.hand = [SKYGRASPER]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "通常召喚")
    assert(ark.cores === 2, `召喚時(e2a)で母艦ネクサスにコア+1 (cores=${ark.cores})`)
    const sky = s.players.p1.field.spirits.find((x) => x.cardId === SKYGRASPER)!
    destroySpirit(s, "p1", sky.instanceId)
    assert(ark.cores === 3, `破壊時(e2b)で母艦ネクサスにコア+1 (cores=${ark.cores})`)

    // 7b: 対象無し（系統MSでも母艦でもないスピリットのみ）では置かれない
    const s2 = game("sd52-001-cores-none")
    const van = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [SKYGRASPER]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "通常召喚")
    assert(van.cores === 1, "対象外のスピリットにはコアが置かれない")
}

console.log("=== 8. SD52-006-e2 (PS装甲)・e3 (コスト以下ブロックされない) ===")
{
    const s = game("sd52-006-ps-unblock")
    const aile = putSpirit(s, "p1", AILE, 4) // Lv3 (cores 4)
    const oppCost4 = putSpirit(s, "p2", STRIKE, 2) // コスト4
    const oppCost7 = putSpirit(s, "p2", FREEDOM, 2) // コスト7
    assert(
        boardResistanceAgainst(s, "p1", aile, {
            op: "bounce",
            scope: "targeted",
            actorPid: "p2",
            sourceColors: ["white"],
            sourceType: "magic",
            sourceCardId: COST4_MAGIC,
        }) !== null,
        "SD52-006 Lv2以上でコスト4以下の相手効果を受けない（e2）",
    )
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: aile.instanceId }) === null, "エールアタック")
    closeFlash(s)
    const errLow = handleAction(s, "p2", { type: "block", instanceId: oppCost4.instanceId })
    assert(errLow !== null, "コスト5以下の相手スピリットからはブロックされない（e3）")
    const errHigh = handleAction(s, "p2", { type: "block", instanceId: oppCost7.instanceId })
    assert(errHigh === null, `コスト7の相手スピリットからはブロックされる (${errHigh})`)
}

console.log("=== 9. SD52-007-e2 (【弾幕】貫通ネクサス破壊)・e3 (PS装甲) ===")
{
    const s = game("sd52-007-pierce")
    const sword = putSpirit(s, "p1", SWORD, 2) // Lv2 (PS装甲有効)
    const oppArk = putNexus(s, "p2", ARCHANGEL, 1) // 【弾幕：コスト5以下】
    assert(
        boardResistanceAgainst(s, "p1", sword, {
            op: "bounce",
            scope: "targeted",
            actorPid: "p2",
            sourceColors: ["white"],
            sourceType: "magic",
            sourceCardId: COST4_MAGIC,
        }) !== null,
        "SD52-007 Lv2以上でコスト4以下の相手効果を受けない（e3）",
    )
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sword.instanceId }) === null, "ソードアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(canActivateAbility(s, "p1", sword.instanceId, "SD52-007-e2"), "SD52-007-e2 が起動できる")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: sword.instanceId, effectId: "SD52-007-e2" })
    assert(err === null, `SD52-007-e2 発動成功 (${err})`)
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppArk.instanceId), "【弾幕】を持つ相手ネクサスを破壊できた")
    // 2回目はターン1回で起動不可
    putNexus(s, "p2", ARCHANGEL, 1)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(!canActivateAbility(s, "p1", sword.instanceId, "SD52-007-e2"), "同ターン2回目は起動できない")
}

console.log("=== 10. SD52-008-e2 (BP10000以下2体戻し・1体のみ不可)・e3 (PS装甲) ===")
{
    const s = game("sd52-008-bounce2")
    const launcher = putSpirit(s, "p1", LAUNCHER, 3) // Lv2 (cores 3, PS装甲有効)
    assert(
        boardResistanceAgainst(s, "p1", launcher, {
            op: "bounce",
            scope: "targeted",
            actorPid: "p2",
            sourceColors: ["white"],
            sourceType: "magic",
            sourceCardId: COST4_MAGIC,
        }) !== null,
        "SD52-008 Lv2でコスト4以下の相手効果を受けない（e3）",
    )
    // 相手場に BP10000以下が1体＋BP10000超（フリーダムLv3 BP13000）が1体 → 対象1体だけなので使えない（Q17149）
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", FREEDOM, 4)
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: launcher.instanceId }) === null, "ランチャーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(!canActivateAbility(s, "p1", launcher.instanceId, "SD52-008-e2"), "BP10000以下が1体だけでは起動できない（Q17149）")
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: launcher.instanceId, effectId: "SD52-008-e2" })
    assert(err1 !== null, "対象1体だけではサーバーでも拒否される")

    // BP10000以下をもう1体足す → 2体戻せる
    putSpirit(s, "p2", DUEL, 1)
    assert(canActivateAbility(s, "p1", launcher.instanceId, "SD52-008-e2"), "BP10000以下が2体いれば起動できる")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: launcher.instanceId, effectId: "SD52-008-e2" })
    assert(err2 === null, `SD52-008-e2 発動成功 (${err2})`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === FREEDOM, "BP10000以下の2体が手札に戻り、BP10000超だけ残った")
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes(DUEL), "2体が相手の手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part2172）")
