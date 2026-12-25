// smoke パート1984（CB04 u01 赤・紫34枚）
import {
    assert,
    cardHasColor,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    endTurn,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
    takeLifeAndResolve,
} from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { instanceSymbolCount, instHasColor } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const ok = (r: string | null): boolean => r === null

console.log("=== 前提: CB04 u01 全34枚の機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    const expected: [string, string, string][] = [
        ["CB04-001", "ゴウラム", "spirit"],
        ["CB04-002", "仮面ライダークウガ グローイングフォーム", "spirit"],
        ["CB04-003", "仮面ライダークウガ マイティフォーム", "spirit"],
        ["CB04-004", "仮面ライダークウガ＆トライチェイサー2000", "spirit"],
        ["CB04-005", "仮面ライダークウガ ペガサスフォーム", "spirit"],
        ["CB04-006", "仮面ライダークウガ タイタンフォーム", "spirit"],
        ["CB04-007", "仮面ライダークウガ ドラゴンフォーム", "spirit"],
        ["CB04-008", "仮面ライダークウガ アメイジングマイティ", "spirit"],
        ["CB04-010", "仮面ライダークウガ ライジングアルティメット", "spirit"],
        ["CB04-072", "ライジングマイティキック", "magic"],
        ["CB04-X01", "仮面ライダービルド ラビットタンクハザードフォーム", "spirit"],
        ["CB04-X02", "仮面ライダークウガ ライジングマイティ", "spirit"],
        ["CB04-011", "仮面ライダービルド ホークガトリングフォーム", "spirit"],
        ["CB04-013", "メ・バヂス・バ", "spirit"],
        ["CB04-014", "マスカレイド・ドーパント", "spirit"],
        ["CB04-015", "クレイドール・ドーパント", "spirit"],
        ["CB04-016", "スミロドン・ドーパント", "spirit"],
        ["CB04-017", "ズ・ゴオマ・グ", "spirit"],
        ["CB04-018", "ゴ・バダー・バ", "spirit"],
        ["CB04-019", "タブー・ドーパント", "spirit"],
        ["CB04-020", "仮面ライダーガオウ", "spirit"],
        ["CB04-021", "ウェザー・ドーパント", "spirit"],
        ["CB04-022", "ゴ・ガドル・バ", "spirit"],
        ["CB04-024", "仮面ライダーネガ電王 ネガフォーム", "spirit"],
        ["CB04-025", "仮面ライダー幽汽 ハイジャックフォーム", "spirit"],
        ["CB04-026", "テラー・ドーパント", "spirit"],
        ["CB04-027", "ユートピア・ドーパント", "spirit"],
        ["CB04-056", "4コマ忍法刀", "brave"],
        ["CB04-067", "園咲家", "nexus"],
        ["CB04-073", "ネガワイルドショット", "magic"],
        ["CB04-X04", "ン・ダグバ・ゼバ", "ultimate"],
        ["CB04-028", "仮面ライダービルド ニンニンコミックフォーム", "spirit"],
    ]
    for (const [id, name, type] of expected) {
        const c = getCard(id)
        assert(c.name === name && c.type === type, `${id} は ${name} (${type})`)
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const b = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function toAttackStep(s: GameState, pid: PlayerId = "p1") {
    assert(ok(handleAction(s, pid, { type: "nextPhase" })), "アタックステップへ")
    assert(s.phase === "attack", "phase=attack")
}

function passFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function takeLife(s: GameState) {
    const defPid: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
    return takeLifeAndResolve(s, defPid)
}

function destroyByOpp(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>) {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    return destroySpirit(s, pid, inst.instanceId, "destroy", { sourcePid: oppPid, sourceType: "magic" })
}

console.log("=== 1. CB04-001 ゴウラム ===")
{
    const s = game("cb04-001")
    s.players.p1.trashCards = ["CB04-013", "CB04-067", "CB04-002"]
    s.players.p1.hand = ["CB04-001"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "ゴウラム召喚")
    assert(s.players.p1.hand.includes("CB04-002"), "召喚時でトラッシュの系統「仮面」スピリットを回収")
    assert(!s.players.p1.hand.includes("CB04-013") && !s.players.p1.hand.includes("CB04-067"), "非仮面・ネクサスは回収されない")

    const kuuga = putSpirit(s, "p1", "CB04-002", 1)
    const nonKuuga = putSpirit(s, "p1", "CB04-011", 1)
    const gouram = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-001")!
    assert(effectiveBp(s, "p1", kuuga) === 2000, "メインステップではクウガBPそのまま")
    toAttackStep(s)
    assert(effectiveBp(s, "p1", kuuga) === 2000, "ゴウラムLv1ではクウガBP+3000されない")
    gouram.cores = 4
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", kuuga) === 5000, "ゴウラムLv2自分のアタックステップでクウガBP+3000")
    assert(effectiveBp(s, "p1", nonKuuga) === 3000, "名前にクウガを含まないビルドはBP+3000されない")
}

console.log("=== 2. CB04-002 仮面ライダークウガ グローイングフォーム ===")
{
    const s = game("cb04-002-yes")
    s.players.p1.deck = ["CB04-013", "CB04-003", "CB04-067", VANILLA]
    s.players.p1.hand = ["CB04-002"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "グローイング召喚")
    assert(s.players.p1.hand.includes("CB04-003"), "3枚オープンして系統「仮面」1枚を手札へ")
    assert(s.players.p1.trashCards.includes("CB04-013") && s.players.p1.trashCards.includes("CB04-067"), "残りは破棄")

    const s2 = game("cb04-002-no", true)
    s2.players.p1.deck = ["CB04-003", VANILLA, VANILLA, VANILLA]
    s2.players.p1.hand = ["CB04-002"]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice?.kind === "option", "任意確認が出る")
    assert(ok(handleAction(s2, "p1", { type: "resolveChoice" })), "任意を断る")
    assert(s2.players.p1.deck.length === 4 && s2.players.p1.hand.length === 0, "断ればデッキは動かない")
}

console.log("=== 3. CB04-003 仮面ライダークウガ マイティフォーム（チェンジ対話入れ替え含む） ===")
{
    const s = game("cb04-003", true)
    const atk = putSpirit(s, "p1", "CB04-002", 1) // 仮面・コスト3
    const otherKamen = putSpirit(s, "p1", "CB04-004", 1) // 仮面・コスト4
    putSpirit(s, "p1", "CB04-001", 1) // 非仮面
    putSpirit(s, "p1", "CB04-010", 1) // 仮面だがコスト9
    s.players.p1.hand = ["CB04-003"]
    toAttackStep(s)
    assert(ok(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })), "クウガアタック")
    handleAction(s, "p2", { type: "pass" })
    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" })
    assert(ok(res), "マイティフォーム【チェンジ】発動")
    assert(s.pendingChoice?.kind === "target", "入れ替え対象の選択待ちになる")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(atk.instanceId), "コスト3仮面は入れ替え候補")
    assert(cands.includes(otherKamen.instanceId), "コスト4仮面も入れ替え候補")
    assert(cands.length === 2, "非仮面・コスト7以上は候補外")
    assert(ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: atk.instanceId })), "アタック中のクウガと入れ替え")
    const mighty = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-003")!
    assert(mighty !== undefined && !mighty.isRested, "回復状態で入れ替わった")
    assert(s.battle?.attackerInstanceId === mighty.instanceId, "バトルを続ける")
    assert(effectiveBp(s, "p1", mighty) === 3000 + 2000, "このバトルの間BP+2000が引き継がれる")

    const s2 = game("cb04-003-atk")
    const mLv2 = putSpirit(s2, "p1", "CB04-003", 3) // Lv2
    const mLv3 = putSpirit(s2, "p1", "CB04-003", 4) // Lv3
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: mLv2.instanceId })
    assert(s2.players.p1.hand.length === 0, "Lv2ではアタック時ドローなし")
    passFlash(s2)
    takeLife(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: mLv3.instanceId })
    assert(s2.players.p1.hand.length === 2, "Lv3アタック時で2枚ドロー")
}

console.log("=== 4. CB04-004 仮面ライダークウガ＆トライチェイサー2000 ===")
{
    const s = game("cb04-004")
    const lv1 = putSpirit(s, "p1", "CB04-004", 1)
    const lv2 = putSpirit(s, "p1", "CB04-004", 3)
    putSpirit(s, "p2", VANILLA, 1)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: lv1.instanceId })
    assert(s.players.p1.hand.length === 1 && effectiveBp(s, "p1", lv1) === 7000, "Lv1アタック時1ドロー＆BP+3000")
    assert(!spiritHasKeyword(s, "p1", lv1, "shinGekitotsu"), "Lv1では真・激突なし")
    passFlash(s)
    assert(ok(handleAction(s, "p2", { type: "takeLife" })), "Lv1ではライフで受けられる")

    handleAction(s, "p1", { type: "attack", instanceId: lv2.instanceId })
    assert(spiritHasKeyword(s, "p1", lv2, "shinGekitotsu"), "Lv2で真・激突あり")
    passFlash(s)
    assert(!ok(handleAction(s, "p2", { type: "takeLife" })), "Lv2真・激突でライフ受け不可")
}

console.log("=== 5. CB04-005 仮面ライダークウガ ペガサスフォーム ===")
{
    const s = game("cb04-005")
    const host = putSpirit(s, "p1", "CB04-002", 1)
    putSpirit(s, "p2", "CB04-003", 1) // BP3000
    putSpirit(s, "p2", "CB04-004", 1) // BP4000
    putSpirit(s, "p2", "CB04-010", 1) // BP8000
    s.players.p1.hand = ["CB04-005"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-005-e1" })), "ペガサス【チェンジ】")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === "CB04-010", "BP合計7000まで（3000+4000）を破壊し8000は残る")

    const s2 = game("cb04-005-lv2")
    const peg = putSpirit(s2, "p1", "CB04-005", 1) // Lv1
    const big = putSpirit(s2, "p2", "CB04-010", 4) // BP12000
    const mid = putSpirit(s2, "p2", "CB04-010", 1) // BP8000（破壊耐性なし）
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: peg.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(!ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: peg.instanceId, effectId: "CB04-005-e2" })), "Lv1では起動不可")
    peg.cores = 3
    refreshLevelAsOverrides(s2)
    assert(ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: peg.instanceId, effectId: "CB04-005-e2" })), "Lv2で起動成功")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === mid.instanceId), "BP8000が破壊された")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BP12000は残る")
    assert(s2.players.p1.hand.includes("CB04-005") && s2.players.p1.field.spirits.length === 0, "ペガサスは手札に戻った")
}

console.log("=== 6. CB04-006 仮面ライダークウガ タイタンフォーム ===")
{
    const s = game("cb04-006")
    const host = putSpirit(s, "p1", "CB04-002", 1)
    putNexus(s, "p2", "CB04-067", 0)
    s.players.p1.hand = ["CB04-006"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-006-e1" })), "タイタン【チェンジ】")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサス1つを破壊")

    const titan = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-006")!
    titan.isRested = true
    s.players.p2.hand = ["CB04-073"]
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === titan.instanceId), "相手の効果では破壊されない")
}

console.log("=== 7. CB04-007 仮面ライダークウガ ドラゴンフォーム ===")
{
    const s = game("cb04-007")
    const host = putSpirit(s, "p1", "CB04-002", 1)
    putSpirit(s, "p2", VANILLA, 1) // シンボル1
    putSpirit(s, "p2", "CB04-010", 1) // シンボル2
    s.players.p1.hand = ["CB04-007"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-007-e1" })), "ドラゴン【チェンジ】")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === VANILLA, "シンボル2つだけ破壊されシンボル1つは残る")

    const s2 = game("cb04-007-atk")
    const drag = putSpirit(s2, "p1", "CB04-007", 2) // Lv2
    const oppHost = putSpirit(s2, "p2", "CB04-004", 1)
    combineBrave(s2, "p2", oppHost, "CB04-056")
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: drag.instanceId })
    assert(s2.players.p1.hand.length === 1, "Lv2アタック時1ドロー")
    assert((oppHost.braveRefs?.length ?? 0) === 0, "相手の合体ブレイヴ1つを破壊")
}

console.log("=== 8. CB04-008 仮面ライダークウガ アメイジングマイティ ===")
{
    const s = game("cb04-008")
    const baseKuuga = putSpirit(s, "p1", "CB04-010", 3) // 赤コスト9・クウガ
    putSpirit(s, "p2", "CB04-010", 4) // BP12000
    s.players.p1.hand = ["CB04-008"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: baseKuuga.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseKuuga.instanceId })), "赤コスト6以上に手札から《煌臨》")
    const amz = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-008")!
    assert(s.players.p2.field.spirits.length === 0, "煌臨時でBP15000以下破壊")
    assert(amz.soulCoreOn === true && s.players.p1.trashCards.includes("CB04-010"), "クウガ煌臨元破棄でトラッシュのソウルコアを自身へ回収")

    const sNoKuuga = game("cb04-008-nokuuga")
    const baseBuild = putSpirit(sNoKuuga, "p1", "CB04-X01", 3) // 赤コスト7・非クウガ
    sNoKuuga.players.p1.hand = ["CB04-008"]
    toAttackStep(sNoKuuga)
    handleAction(sNoKuuga, "p1", { type: "attack", instanceId: baseBuild.instanceId })
    handleAction(sNoKuuga, "p2", { type: "pass" })
    assert(ok(handleAction(sNoKuuga, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseBuild.instanceId })), "ビルドにも煌臨可能")
    const amz2 = sNoKuuga.players.p1.field.spirits.find((x) => x.cardId === "CB04-008")!
    assert(!amz2.soulCoreOn && (amz2.kourinOrigins?.length ?? 0) === 1, "クウガを含まない煌臨元ではソウルコア回収しない")

    const sWin = game("cb04-008-win")
    const amzWin = putSpirit(sWin, "p1", "CB04-008", 3) // Lv2 BP12000
    const oppBlk = putSpirit(sWin, "p2", VANILLA, 1) // BP1000
    const lifeBefore = sWin.players.p2.life
    toAttackStep(sWin)
    handleAction(sWin, "p1", { type: "attack", instanceId: amzWin.instanceId })
    passFlash(sWin)
    declareBlock(sWin, "p2", oppBlk.instanceId)
    passFlash(sWin)
    assert(sWin.players.p2.life === lifeBefore - 1, "Lv2アタック時BP比べ勝利で相手ライフ-1")
}

console.log("=== 9. CB04-010 仮面ライダークウガ ライジングアルティメット ===")
{
    const s = game("cb04-010")
    const lv1 = putSpirit(s, "p1", "CB04-010", 1) // Lv1 BP8000
    const lv2 = putSpirit(s, "p1", "CB04-010", 4) // Lv2 BP12000 (+10000 = 22000)
    const opp12 = putSpirit(s, "p2", "CB04-010", 4) // BP12000
    const opp20 = putSpirit(s, "p2", "CB04-010", 6) // BP20000
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: lv1.instanceId })
    assert(s.players.p2.field.spirits.length === 2, "Lv1(BP8000)ではBP12000以上を破壊できない")
    passFlash(s)
    takeLife(s)
    handleAction(s, "p1", { type: "attack", instanceId: lv2.instanceId })
    assert(effectiveBp(s, "p1", lv2) === 22000, "Lv2アタック中BP+10000で22000")
    assert(s.players.p2.field.spirits.length === 1, "22000以下のBP20000相手1体を破壊")
    assert(opp12.instanceId !== opp20.instanceId, "2体別個体")
}

console.log("=== 11. CB04-072 ライジングマイティキック ===")
{
    const s = game("cb04-072")
    const kuuga = putSpirit(s, "p1", "CB04-002", 1)
    const nonKuuga = putSpirit(s, "p1", "CB04-011", 1)
    putSpirit(s, "p2", "CB04-003", 1) // BP3000
    putSpirit(s, "p2", "CB04-004", 1) // BP4000
    s.players.p1.hand = ["CB04-072"]
    assert(effectiveCost(s, "p1", getCard("CB04-072")) === 3, "通常時はコスト5（赤軽減2で3）")
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: nonKuuga.instanceId })
    assert(effectiveCost(s, "p1", getCard("CB04-072")) === 3, "非クウガのアタック中はコスト5のまま（赤軽減2で3）")
    passFlash(s)
    takeLife(s)
    handleAction(s, "p1", { type: "attack", instanceId: kuuga.instanceId })
    assert(effectiveCost(s, "p1", getCard("CB04-072")) === 1, "クウガのアタック中は手札のコスト3（赤軽減2で1）")
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })), "ライジングマイティキック使用")
    assert(s.players.p2.field.spirits.length === 0, "BP合計10000まで2体破壊")
    assert(s.players.p1.hand.length === 2, "仮面がいるので破壊した2体ぶん2ドロー")

    const sNoKamen = game("cb04-072-nokamen")
    const gouram = putSpirit(sNoKamen, "p1", "CB04-001", 1) // 動器（非仮面）
    putSpirit(sNoKamen, "p2", VANILLA, 1)
    sNoKamen.players.p1.hand = ["CB04-072"]
    toAttackStep(sNoKamen)
    handleAction(sNoKamen, "p1", { type: "attack", instanceId: gouram.instanceId })
    handleAction(sNoKamen, "p2", { type: "pass" })
    assert(ok(handleAction(sNoKamen, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })), "非仮面盤面で使用")
    assert(sNoKamen.players.p2.field.spirits.length === 0 && sNoKamen.players.p1.hand.length === 0, "仮面不在なのでドロー0")
}

console.log("=== 12. CB04-X01 仮面ライダービルド ラビットタンクハザードフォーム ===")
{
    const s = game("cb04-x01")
    const host = putSpirit(s, "p1", "CB04-002", 2) // 入れ替え後Lv2になるようコア2
    putSpirit(s, "p2", "CB04-010", 4) // BP12000
    putUltimate(s, "p2", "CB04-X04", 1) // BP15000
    s.players.p1.hand = ["CB04-X01"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-X01-e1" })), "ハザード【チェンジ】")
    assert(s.players.p2.field.spirits.length === 0, "BP14000以下のスピリット破壊")
    assert(s.players.p2.field.ultimates.length === 1, "BP15000アルティメットは残る")
    const lifeBefore = s.players.p2.life
    const resBefore = s.players.p2.reserve
    passFlash(s)
    takeLife(s)
    assert(s.players.p2.life === lifeBefore - 2 && s.players.p2.reserve === resBefore + 1, "Lv2バトル終了時に相手ライフ1をボイドへ")
}

console.log("=== 13. CB04-X02 仮面ライダークウガ ライジングマイティ ===")
{
    const s = game("cb04-x02")
    const host = putSpirit(s, "p1", "CB04-002", 3) // 入れ替え後Lv2になるようコア3
    const ally = putSpirit(s, "p1", "CB04-001", 1)
    s.players.p1.hand = ["CB04-X02"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-X02-e1" })), "ライジングマイティ【チェンジ】")
    assert(instanceSymbolCount(ally) === 2, "このターンの間、自分のスピリットすべてのシンボルを赤2つにする")

    const s2 = game("cb04-x02-atk")
    const rm = putSpirit(s2, "p1", "CB04-X02", 3) // Lv2
    putSpirit(s2, "p2", "CB04-004", 4) // Lv3 BP8000
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: rm.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "BP12000以下を破壊")
    assert(s2.players.p1.hand.length === 3, "破壊したLv3スピリットと同じ3枚ドロー")
}

console.log("=== 14. CB04-011 仮面ライダービルド ホークガトリングフォーム ===")
{
    const s = game("cb04-011")
    const host = putSpirit(s, "p1", "CB04-002", 3) // 入れ替え後Lv2
    putSpirit(s, "p2", "CB04-003", 1) // BP3000
    putSpirit(s, "p2", "CB04-005", 1) // BP3000
    putSpirit(s, "p2", "CB04-010", 1) // BP8000
    s.players.p1.hand = ["CB04-011"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-011-e1" })), "ホークガトリング【チェンジ】")
    assert(s.players.p2.hand.length === 2 && s.players.p2.field.spirits.length === 1, "BP合計6000まで2体手札戻し・8000は残る")
    const hg = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-011")!
    assert(effectiveBp(s, "p1", hg) === 5000 + 3000, "Lv2アタック中BP+3000")
}

console.log("=== 15. CB04-013 メ・バヂス・バ ===")
{
    const s = game("cb04-013")
    const me = putSpirit(s, "p1", "CB04-013", 3) // Lv2
    const oppRest5 = putSpirit(s, "p2", "CB04-022", 1, true) // コスト5・疲労
    const oppRest6 = putSpirit(s, "p2", "CB04-024", 1, true) // コスト6・疲労
    s.players.p1.hand = [VANILLA] // 赤なのでコスト不可
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(!ok(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB04-013-e1" })), "紫スピリット以外の手札では払えない")
    s.players.p1.hand = ["CB04-014"] // 紫スピリット
    assert(ok(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB04-013-e1" })), "紫スピリット破棄で発動")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRest5.instanceId), "疲労コスト5が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRest6.instanceId), "コスト6は残る")
}

console.log("=== 16. CB04-014 マスカレイド・ドーパント ===")
{
    assert(getCard("CB04-014").effects.some((e) => e.kind === "deckRule" && e.rule === "anyCopies"), "デッキ何枚でも可")
    const s = game("cb04-014")
    const m = putSpirit(s, "p1", "CB04-014", 1)
    s.players.p1.deck = ["CB04-013", "CB04-015", VANILLA]
    destroyByOpp(s, "p1", m)
    assert(s.players.p1.hand.includes("CB04-015") && !s.players.p1.hand.includes("CB04-013"), "破壊時2枚オープンでドーパントのみ回収")
    assert(s.players.p1.trashCards.includes("CB04-013"), "非ドーパントは破棄")
}

console.log("=== 17. CB04-015 クレイドール・ドーパント ===")
{
    const s = game("cb04-015")
    s.players.p1.hand = ["CB04-015"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "クレイドール召喚")
    assert(s.players.p1.hand.length === 1, "召喚時1ドロー")
    const cd = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-015")!
    cd.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    s.players.p1.hand = ["CB04-014"]
    destroyByOpp(s, "p1", cd)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cd.instanceId && x.isRested), "手札1枚破棄で疲労状態で場に残る")
    assert(s.players.p1.hand.length === 1, "ドーパントを破棄したので1ドロー")

    cd.isRested = false
    s.players.p1.hand = [VANILLA]
    destroyByOpp(s, "p1", cd)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cd.instanceId && x.isRested), "非ドーパント破棄でも場に残る")
    assert(s.players.p1.hand.length === 0, "非ドーパント破棄ではドロー0")
}

console.log("=== 18. CB04-016 スミロドン・ドーパント ===")
{
    const s = game("cb04-016")
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["CB04-016"]
    endTurn(s)
    toAttackStep(s, "p2")
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passFlash(s)
    takeLife(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB04-016"), "相手スピリットによるライフ減少で手札から無償召喚")

    const s2 = game("cb04-016-atk")
    const smi = putSpirit(s2, "p1", "CB04-016", 3) // Lv2 BP3000
    const opp = putSpirit(s2, "p2", VANILLA, 2)
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: smi.instanceId })
    assert(effectiveBp(s2, "p1", smi) === 6000 && opp.cores === 1, "Lv2アタック時BP+3000＆相手コア1除去")
}

console.log("=== 19. CB04-017 ズ・ゴオマ・グ ===")
{
    const s = game("cb04-017")
    s.players.p1.trashCards = ["CB04-017"]
    const opp = putSpirit(s, "p2", VANILLA, 2)
    endTurn(s)
    const gooma = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-017")!
    assert(gooma !== undefined, "エンドステップにトラッシュから召喚")
    destroyByOpp(s, "p1", gooma)
    assert(opp.cores === 1, "破壊時で相手スピリットのコア1個をリザーブへ")
}

console.log("=== 20. CB04-018 ゴ・バダー・バ ===")
{
    const s = game("cb04-018")
    const opp2 = putSpirit(s, "p2", VANILLA, 3)
    const opp3 = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = ["CB04-018"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "ゴ・バダー・バ召喚")
    assert(opp2.cores + opp3.cores === 5, "召喚時で相手スピリットのコア1個をリザーブへ")
    const bada = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-018")!
    bada.cores = 3 // Lv2 BP5000
    s.players.p1.soulCore = { zone: "instance", instanceId: bada.instanceId }
    bada.soulCoreOn = true
    opp2.cores = 2
    opp3.cores = 3
    refreshLevelAsOverrides(s)
    toAttackStep(s)
    assert(!ok(handleAction(s, "p1", { type: "attack", instanceId: bada.instanceId, targetSpiritInstanceId: opp3.instanceId })), "コア3個には指定アタック不可")
    assert(ok(handleAction(s, "p1", { type: "attack", instanceId: bada.instanceId, targetSpiritInstanceId: opp2.instanceId })), "コア2個以下に指定アタック可能")
    assert(effectiveBp(s, "p1", bada) === 10000, "ソウルコアありLv2アタック中BP+5000")
}

console.log("=== 21. CB04-019 タブー・ドーパント（相手選択対話含む） ===")
{
    const s = game("cb04-019", true)
    const fodder = putSpirit(s, "p1", VANILLA, 1)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    const oppB = putSpirit(s, "p2", "CB04-002", 1)
    s.players.p1.hand = ["CB04-019"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: fodder.instanceId })
    }
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2", "相手が破壊するスピリットを選ぶ")
    assert(ok(handleAction(s, "p2", { type: "resolveChoice", instanceId: oppB.instanceId })), "相手がoppBを選んで破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "oppBが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "oppAは残る")

    const s2 = game("cb04-019-flash")
    const tabu = putSpirit(s2, "p1", "CB04-019", 3) // Lv2
    const opp = putSpirit(s2, "p2", VANILLA, 2)
    const oppTrashBefore = s2.players.p2.trashCores
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: tabu.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(ok(handleAction(s2, "p1", { type: "activateAbility", instanceId: tabu.instanceId, effectId: "CB04-019-e2" })), "タブーLv2フラッシュ発動")
    assert(tabu.cores === 1 && opp.cores === 1 && s2.players.p2.trashCores === oppTrashBefore + 1, "自コア2をリザーブへ移し相手コア1を相手トラッシュへ")
}

console.log("=== 22. CB04-020 仮面ライダーガオウ ===")
{
    const s = game("cb04-020")
    const opp1 = putSpirit(s, "p2", VANILLA, 2)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["CB04-020"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "ガオウ召喚")
    assert(opp1.cores === 1 && opp2.cores === 1, "召喚時コア3除去だが0個にはできないので両方1個残る")
    opp1.cores = 4
    const gaoh = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-020")!
    destroyByOpp(s, "p1", gaoh)
    assert(opp1.cores === 1 && opp2.cores === 1, "破壊時もコア3除去で1個残る")
}

console.log("=== 23. CB04-021 ウェザー・ドーパント（Q13051 1体のみ残る含む） ===")
{
    const s = game("cb04-021")
    putSpirit(s, "p1", "CB04-021", 1) // Lv1
    const d1 = putSpirit(s, "p1", "CB04-014", 1)
    const d2 = putSpirit(s, "p1", "CB04-015", 1)
    destroyTargetsBatch(s, "p2", [d1, d2].map((x) => ({ pid: "p1", instanceId: x.instanceId })), { sourcePid: "p2", sourceType: "magic" })
    const survived = [d1, d2].filter((d) => s.players.p1.field.spirits.some((x) => x.instanceId === d.instanceId))
    assert(survived.length === 1 && survived[0]!.isRested, "Q13051：同時破壊でも残るのはドーパント1体だけ")

    const s2 = game("cb04-021-atk")
    const w = putSpirit(s2, "p1", "CB04-021", 3) // Lv2
    const ownRest = putSpirit(s2, "p1", VANILLA, 1, true)
    toAttackStep(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: w.instanceId })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === ownRest.instanceId), "自身以外の疲労スピリットを破壊")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === w.instanceId), "自身は対象外")
    assert(s2.players.p1.hand.length === 1, "破壊したので1ドロー")
}

console.log("=== 24. CB04-022 ゴ・ガドル・バ ===")
{
    const s = game("cb04-022")
    const gad = putSpirit(s, "p1", "CB04-022", 4) // Lv3
    const oppBlk = putSpirit(s, "p2", VANILLA, 1)
    const oppCores = putSpirit(s, "p2", "CB04-010", 5)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: gad.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCores.instanceId), "Lv3アタック時で相手スピリット1体のコアすべて除去")
    passFlash(s)
    assert(!ok(handleAction(s, "p2", { type: "block", instanceId: oppBlk.instanceId })), "相手手札0枚なのでブロック不可")
    s.players.p2.hand = [VANILLA]
    assert(ok(handleAction(s, "p2", { type: "block", instanceId: oppBlk.instanceId })), "手札1枚破棄でブロック成功")
    assert(s.players.p2.hand.length === 0, "ブロック時に相手手札1枚が破棄された")

    const sDes = game("cb04-022-des")
    const g1 = putSpirit(sDes, "p1", "CB04-022", 1)
    sDes.players.p1.trashCards = ["CB04-X04"]
    destroyByOpp(sDes, "p1", g1)
    assert(sDes.players.p1.field.ultimates.some((x) => x.cardId === "CB04-X04"), "相手による破壊時でトラッシュからン・ダグバ・ゼバを無償召喚")

    const sVan = game("cb04-022-van")
    const g2 = putSpirit(sVan, "p1", "CB04-022", 1)
    sVan.players.p1.hand = ["CB04-X04"]
    const oppSmi = putSpirit(sVan, "p2", "CB04-016", 3) // アタック時コア1除去
    endTurn(sVan)
    toAttackStep(sVan, "p2")
    handleAction(sVan, "p2", { type: "attack", instanceId: oppSmi.instanceId })
    assert(!sVan.players.p1.field.spirits.some((x) => x.instanceId === g2.instanceId), "相手効果で消滅")
    assert(sVan.players.p1.field.ultimates.some((x) => x.cardId === "CB04-X04"), "相手による消滅時で手札からン・ダグバ・ゼバを無償召喚")
}

console.log("=== 25. CB04-024 仮面ライダーネガ電王 ネガフォーム ===")
{
    const s = game("cb04-024")
    const nega = putSpirit(s, "p1", "CB04-024", 3) // Lv2
    combineBrave(s, "p1", nega, "CB04-056")
    const ally = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: nega.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p1.hand.length === 2, "アタック時コア2除去で2体消滅→2ドロー")
    passFlash(s)
    takeLife(s)

    const oppBlk = putSpirit(s, "p2", VANILLA, 1)
    const oppSac = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId })
    passFlash(s)
    assert(ok(handleAction(s, "p2", { type: "block", instanceId: oppBlk.instanceId })), "相手スピリット1体破壊してブロック")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSac.instanceId), "ブロックコストで相手スピリット1体が破壊された")
}

console.log("=== 26. CB04-025 仮面ライダー幽汽 ハイジャックフォーム ===")
{
    const s = game("cb04-025")
    const victim = putSpirit(s, "p1", VANILLA, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 3)
    const opp2 = putSpirit(s, "p2", VANILLA, 3)
    placeBurst(s, "p1", "CB04-025")
    destroyByOpp(s, "p1", victim)
    assert(opp1.cores === 1 && opp2.cores === 1, "バーストで相手2体からコア2個ずつリザーブへ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB04-025"), "その後無償召喚")

    const yuuki = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-025")!
    yuuki.cores = 3
    opp2.cores = 3
    refreshLevelAsOverrides(s)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: yuuki.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "コア1個が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "コア3個は残る")
}

console.log("=== 27. CB04-026 テラー・ドーパント ===")
{
    const s = game("cb04-026")
    s.players.p1.trashCards = ["CB04-014"]
    const opp = putSpirit(s, "p2", VANILLA, 5)
    s.players.p1.hand = ["CB04-026"]
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "テラー召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB04-014"), "トラッシュからドーパント無償召喚")
    assert(opp.cores === 2, "そうしたとき相手スピリットのコア3個をリザーブへ")

    const terror = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-026")!
    terror.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: terror.instanceId })
    passFlash(s)
    assert(!ok(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })), "コア2以下の相手スピリットはブロック不可")
    takeLife(s)
    endTurn(s)
    toAttackStep(s, "p2")
    assert(!ok(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })), "コア2以下の相手スピリットはアタック不可")

    const sNo = game("cb04-026-no")
    sNo.players.p1.trashCards = ["CB04-013"] // 非ドーパント
    const oppNo = putSpirit(sNo, "p2", VANILLA, 5)
    sNo.players.p1.hand = ["CB04-026"]
    assert(ok(handleAction(sNo, "p1", { type: "summon", handIndex: 0 })), "ドーパントなしで召喚")
    assert(oppNo.cores === 5, "召喚できなければコア除去も不発")
}

console.log("=== 28. CB04-027 ユートピア・ドーパント（Q13064 2体で+8含む） ===")
{
    const s = game("cb04-027")
    s.players.p2.hand = [VANILLA] // 本来コスト1
    const u1 = putSpirit(s, "p1", "CB04-027", 3) // Lv2
    assert(effectiveCost(s, "p2", getCard(VANILLA)) === 3, "1体いるので相手手札コスト+2")
    putSpirit(s, "p1", "CB04-027", 1) // 2体目
    assert(effectiveCost(s, "p2", getCard(VANILLA)) === 9, "Q13064：2体いるのでそれぞれ+4で合計+8（1+8=9）")
    const opp = putSpirit(s, "p2", VANILLA, 4)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: u1.instanceId })
    assert(opp.cores === 1, "Lv2アタック時相手コア3個をリザーブへ")
}

console.log("=== 29. CB04-056 4コマ忍法刀 ===")
{
    const s = game("cb04-056")
    const host = putSpirit(s, "p1", "CB04-004", 1) // 仮面・コスト4
    combineBrave(s, "p1", host, "CB04-056") // ブレイヴコスト4（合計8だがチェンジ入替時は0扱い→コスト4で対象内）
    s.players.p1.hand = ["CB04-005"] // コスト4・コスト6以下と入れ替え（合体条件コスト4以上を満たす）
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-005-e1" })), "4コマ忍法刀のコスト0扱いでコスト4+4の合体スピリットと入れ替え可能")
    const pegasus = s.players.p1.field.spirits.find((x) => x.cardId === "CB04-005")!
    assert(pegasus !== undefined && (pegasus.braveRefs?.length ?? 0) === 1, "ブレイヴを引き継いで入れ替わった")

    s.players.p1.hand = ["CB04-002"] // 仮面スピリット
    destroyByOpp(s, "p1", pegasus)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pegasus.instanceId && x.isRested), "仮面スピリット破棄で合体スピリットが疲労で残る")
    assert(s.players.p1.hand.length === 0, "手札の仮面スピリットが破棄された")

    pegasus.isRested = false
    s.players.p1.hand = ["CB04-001"] // 非仮面
    destroyByOpp(s, "p1", pegasus)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === pegasus.instanceId), "非仮面の手札では残れない")
}

console.log("=== 30. CB04-067 園咲家 ===")
{
    const s = game("cb04-067")
    putNexus(s, "p1", "CB04-067", 1) // Lv2
    const dop = putSpirit(s, "p1", "CB04-014", 1)
    const nonDop = putSpirit(s, "p1", "CB04-013", 1)
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: dop.instanceId })
    assert(!instHasColor(dop, "purple"), "Lv2自分アタックステップでアタック中のドーパントは無色")
    assert(instHasColor(nonDop, "purple"), "非ドーパントは紫のまま")
    passFlash(s)
    takeLife(s)

    const opp5 = putSpirit(s, "p2", "CB04-022", 1) // コスト5
    const opp6 = putSpirit(s, "p2", "CB04-024", 1) // コスト6
    endTurn(s)
    toAttackStep(s, "p2")
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p2", { type: "attack", instanceId: opp6.instanceId })
    assert(s.players.p1.hand.length === handBefore, "コスト6疲労ではドローしない")
    passFlash(s)
    takeLife(s)
    handleAction(s, "p2", { type: "attack", instanceId: opp5.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "コスト5以下疲労で1ドロー")
}

console.log("=== 31. CB04-073 ネガワイルドショット ===")
{
    const s = game("cb04-073")
    const nega = putSpirit(s, "p1", "CB04-024", 1)
    const nonNega = putSpirit(s, "p1", "CB04-013", 1)
    const oppRest = putSpirit(s, "p2", VANILLA, 5, true)
    const oppFresh = putSpirit(s, "p2", VANILLA, 5, false)
    s.players.p1.hand = ["CB04-073"]
    assert(effectiveCost(s, "p1", getCard("CB04-073")) === 3, "通常時はコスト5（紫軽減2で3）")
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: nonNega.instanceId })
    assert(effectiveCost(s, "p1", getCard("CB04-073")) === 3, "非ネガのアタック中はコスト5（紫軽減2で3）")
    passFlash(s)
    takeLife(s)
    handleAction(s, "p1", { type: "attack", instanceId: nega.instanceId })
    assert(effectiveCost(s, "p1", getCard("CB04-073")) === 1, "ネガのアタック中はコスト3（紫軽減2で1）")
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })), "ネガワイルドショット使用")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRest.instanceId), "疲労相手1体破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppFresh.instanceId), "回復相手は残る")
}

console.log("=== 32. CB04-X04 ン・ダグバ・ゼバ ===")
{
    const s = game("cb04-x04")
    s.players.p1.hand = ["CB04-X04"]
    assert(!ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "紫スピリット不在では召喚条件を満たさない")
    putSpirit(s, "p1", "CB04-013", 1) // 紫スピリット
    const deckBefore = s.players.p1.deck.length
    assert(ok(handleAction(s, "p1", { type: "summon", handIndex: 0 })), "紫スピリット1体以上で召喚成功")
    assert(s.players.p1.trashCards.length === 5 && s.players.p1.hand.length === 3 && s.players.p1.deck.length === deckBefore - 8, "召喚時デッキ5破棄で3ドロー")

    const dag = s.players.p1.field.ultimates.find((x) => x.cardId === "CB04-X04")!
    dag.cores = 3 // Lv4
    refreshLevelAsOverrides(s)
    s.players.p1.trashCards = ["CB04-014"]
    const oppUlt = putUltimate(s, "p2", "CB04-X04", 2) // 系統「究極」あり→対象外
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: dag.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(!ok(handleAction(s, "p1", { type: "activateAbility", instanceId: dag.instanceId, effectId: "CB04-X04-e2" })), "系統「究極」を持つ相手しかいないので払えない")
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    assert(ok(handleAction(s, "p1", { type: "activateAbility", instanceId: dag.instanceId, effectId: "CB04-X04-e2" })), "非究極スピリットからコア1除去して紫スピリット回収")
    assert(oppSp.cores === 1 && oppUlt.cores === 2 && s.players.p1.hand.includes("CB04-014"), "コア1除去＆紫スピリット回収成功")
}

console.log("=== 33. CB04-028 仮面ライダービルド ニンニンコミックフォーム ===")
{
    const s = game("cb04-028")
    const host = putSpirit(s, "p1", "CB04-002", 2) // 入れ替え後Lv2
    const opp = putSpirit(s, "p2", "CB04-004", 4) // Lv3 (コア4→3でLv2)
    const oppLv1 = putSpirit(s, "p2", VANILLA, 1) // Lv1
    s.players.p1.hand = ["CB04-028"]
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-028-e1" })), "ニンニンコミック【チェンジ】")
    assert(opp.cores + oppLv1.cores === 4, "相手スピリットからコア1個リザーブへ")
    opp.cores = 3
    oppLv1.cores = 1
    refreshLevelAsOverrides(s)
    passFlash(s)
    assert(!ok(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })), "Lv2相手スピリットからはブロックされない")
    assert(ok(handleAction(s, "p2", { type: "block", instanceId: oppLv1.instanceId })), "Lv1相手スピリットからはブロックされる")
}

console.log("=== 34. CB04-003：相手のアタック中に使っても、相手のスピリットはBP+されない ===")
{
    const s = game("cb04-003-def")
    putSpirit(s, "p1", "CB04-002", 1)
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["CB04-003"]
    s.turnPlayer = "p2"
    toAttackStep(s, "p2")
    assert(ok(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })), "相手がアタック")
    const before = effectiveBp(s, "p2", atk)
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" })), "相手のアタック中に【チェンジ】")
    assert(effectiveBp(s, "p2", atk) === before, "アタックしている「自分の」スピリットがいないので、相手のBPは変わらない")
}

console.log("=== 35. CB04-012 仮面ライダーW ヒートメタル ===")
for (const [label, rested] of [["相手のスピリット1体を疲労させる", false], ["疲労状態の相手の合体スピリットのブレイヴ1つをデッキの下に戻す", true], ["疲労状態の相手の合体スピリットのブレイヴ1つをデッキの下に戻す", false]] as const) {
    const s = game(`cb04-012-${label}-${String(rested)}`, true)
    const host = putSpirit(s, "p1", "CB04-002", 1)
    const opp = putSpirit(s, "p2", "CB04-004", 1, rested)
    const brave = combineBrave(s, "p2", opp, "CB04-056")
    s.players.p1.hand = ["CB04-012"]
    toAttackStep(s)
    assert(ok(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })), "アタック")
    handleAction(s, "p2", { type: "pass" })
    assert(ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB04-012-e1" })), "ヒートメタル【チェンジ】")
    if ((s.pendingChoice?.options ?? []).includes(label)) handleAction(s, "p1", { type: "resolveChoice", option: label })
    const returned = !(opp.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId)
    if (label.startsWith("疲労状態")) assert(returned === rested && (s.players.p2.deck.at(-1) === "CB04-056") === rested, `合体スピリットが${rested ? "疲労状態ならブレイヴがデッキの下へ" : "回復状態ならブレイヴは戻らない"}`)
    else assert(opp.isRested && !returned, "相手のスピリットが疲労し、ブレイヴは残る")
}
{
    const s = game("cb04-012-e2")
    const me = putSpirit(s, "p1", "CB04-012", 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    toAttackStep(s)
    assert(ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })) && opp.isRested && me.cores === 2, "アタック時：相手1体を疲労させ、ボイドからコア1個")
}

console.log("=== 36. CB04-066 九郎ヶ岳遺跡 ===")
for (const [hand, kept] of [[1, 2], [0, 0]] as const) {
    const s = game(`cb04-066-${String(hand)}`)
    putNexus(s, "p1", "CB04-066")
    const targets = ["CB04-003", "CB04-007", VANILLA].map((id) => putSpirit(s, "p1", id, 1))
    s.players.p1.hand = Array.from({ length: hand }, () => VANILLA)
    destroyTargetsBatch(s, "p2", targets.map((x) => ({ pid: "p1", instanceId: x.instanceId })), { sourcePid: "p2", sourceType: "magic" })
    const left = targets.filter((t) => s.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId))
    assert(!left.includes(targets[2]!), "カード名に「クウガ」を含まないスピリットは残らない（Q23740）")
    if (hand === 1) assert(left.length === kept && left.some((x) => x.isRested) && s.players.p1.hand.length === 0, `手札1枚の破棄で「クウガ」すべてが疲労状態で残る（${String(left.length)}体）`)
}
for (const [cardId, targetIds] of [["CB04-066", ["CB04-003", "CB04-007"]], ["BS36-067", ["PX16-01", "PX16-01"]]] as const) {
    // 対話：2体を1枚の破棄で残す。破棄するカードは選べ、選ぶまで確定できない。断れば破棄もしない
    for (const keep of [true, false]) {
        const s = game(`group-discard-${cardId}-${String(keep)}`, true)
        putNexus(s, "p1", cardId, 2)
        s.players.p1.soulCore = { zone: "life" }
        const targets = targetIds.map((id) => putSpirit(s, "p1", id, 1))
        s.players.p1.hand = [VANILLA, "CB04-001"]
        destroyTargetsBatch(s, "p2", targets.map((x) => ({ pid: "p1", instanceId: x.instanceId })), { sourcePid: "p2", sourceType: "magic" })
        assert((s.pendingChoice?.options ?? []).join() === "残す,残さない", `${cardId}：まとめて残すかを聞く`)
        handleAction(s, "p1", { type: "resolveChoice", option: keep ? "残す" : "残さない" })
        if (keep) {
            assert(s.pendingChoice?.kind === "card" && s.pendingChoice.counter?.max === 1, "破棄する手札を1枚選ぶ")
            assert(!ok(handleAction(s, "p1", { type: "resolveChoice" })), "選ばずに確定はできない")
            handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
            handleAction(s, "p1", { type: "resolveChoice" })
        }
        for (let n = 0; n < 4 && s.pendingChoice; n++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.options?.[0] !== undefined ? { option: s.pendingChoice.options[0] } : {}) })
        const left = targets.filter((t) => s.players.p1.field.spirits.some((x) => x.instanceId === t.instanceId)).length
        assert(left === (keep ? 2 : 0) && s.players.p1.hand.join() === (keep ? VANILLA : `${VANILLA},CB04-001`), `${cardId}：${keep ? "選んだ1枚だけを破棄して2体とも残る" : "断れば残らず、手札も減らない"}（${String(left)}体・手札${String(s.players.p1.hand.length)}枚）`)
    }
}
{
    const s = game("cb04-066-draw")
    putNexus(s, "p1", "CB04-066", 2)
    s.players.p1.hand = []
    s.turnPlayer = "p1"
    runTurnStart(s)
    assert(s.players.p1.hand.length === 2, `Lv2：ドローステップは2枚（${String(s.players.p1.hand.length)}枚）`)
}

assert(typeof fireTrigger === "function", "helpers")

console.log("すべてのチェックに合格しました 🎉（part1984）")
