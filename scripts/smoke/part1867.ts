// smoke パート1867（BS40 u10a：BS40-008 / BS40-091 / BS40-CP07 / BS40-CP08 / BS40-RV011）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handCardBanned } from "../../shared/rules/constraints"

const MACH = "BS40-008" // 煌速龍マッハドラゴン（赤・スピリット・コスト6）
const WING = "BS40-091" // セイクリッドウィング（黄・マジック・コスト5）
const GAND = "BS40-CP07" // 防衛皇ガンドバイソン（白・スピリット・コスト8）
const MARCHEL = "BS40-CP08" // 奇術天使マルチェル（黄・スピリット・コスト8）
const MANTI = "BS40-RV011" // マンティゴア（青・スピリット・コスト3・異合/剣獣）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TAURUS = "BS01-X03" // キングタウロス大公（緑・コスト8・殻虫/剣獣・Lv1:1/Lv2:3/Lv3:9）
const SHINOU = "BS40-028" // 風兎の神皇アニマ・ビット（神皇持ち・超・風魔神のダブルドライブ用）
const FUMA = "BS38-CP02" // 超・風魔神（緑・異魔神ブレイヴ・ダブルドライブで手札使用禁止）
const BUSTER = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・バニラ合体）
const BAN_ATT = "BS18-X06" // 相手アタック時 cantUseHandCardsForPid(minCost:4)
const DISCARDER = "BS02-021" // Lv3アタック時 相手手札1枚ランダム破棄
const IMMUNE_ALL = "BS33-040" // 源氏以外の一切の効果を受けない（from:"any"）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MACH).name === "煌速龍マッハドラゴン" && getCard(MACH).cost === 6, "MACHはBS40-008")
    assert(getCard(WING).name === "セイクリッドウィング" && getCard(WING).type === "magic", "WINGはBS40-091")
    assert(getCard(GAND).name === "防衛皇ガンドバイソン" && getCard(GAND).cost === 8, "GANDはBS40-CP07")
    assert(getCard(MARCHEL).name === "奇術天使マルチェル" && getCard(MARCHEL).cost === 8, "MARCHELはBS40-CP08")
    assert(getCard(MANTI).name === "マンティゴア" && getCard(MANTI).family.includes("剣獣"), "MANTIはBS40-RV011")
    assert(getCard(TAURUS).family.includes("剣獣") && getCard(TAURUS).levels.length === 3, "TAURUSはLv3持ち剣獣")
    assert(getCard(SHINOU).family.includes("神皇"), "SHINOUは神皇持ち")
    assert(getCard(FUMA).name === "超・風魔神", "FUMAはBS38-CP02")
    assert(getCard(IMMUNE_ALL).type === "spirit", "IMMUNE_ALLはBS33-040")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setupAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通る (${err ?? "ok"})`)
}

console.log("=== 1. BS40-008（F25）：相手のbattleLockWhileBattling下でも煌臨でき、合体ブレイヴを破壊する（Q6366） ===")
{
    const s = game("bs40-008-q6366")
    // p2: 超・風魔神を神皇2体と左右合体させてアタック中（battleLockWhileBattling lock:"handCards"）
    const h1 = put(s, "p2", SHINOU, 1)
    const h2 = put(s, "p2", SHINOU, 1)
    const fuma = createInstance(FUMA, s.turn, 0)
    h1.braveRefs = [{ instanceId: fuma.instanceId, slot: "left" }]
    h2.braveRefs = [{ instanceId: fuma.instanceId, slot: "right" }]
    s.players.p2.field.combinedBraves.push(fuma)

    // p1: コスト3以上の煌臨先＋手札に BS40-008 と BS40-CP07
    const host = put(s, "p1", TAURUS, 2)
    s.players.p1.hand = [MACH, GAND]
    setupAttackFlash(s, "p2", h1.instanceId)

    // 他のカード（BS40-CP07）は手札使用禁止に掛かるが、BS40-008は受けない
    assert(handCardBanned(s, "p1", GAND) !== null, "BS40-CP07は超・風魔神の手札使用禁止に掛かる")
    assert(handCardBanned(s, "p1", MACH) === null, "BS40-008は超・風魔神の手札使用禁止を受けない")

    // BS40-CP07 の煌臨は拒否される
    const ng = handleAction(s, "p1", { type: "kourin", handIndex: 1, targetInstanceId: host.instanceId })
    assert(ng !== null, "禁止下ではBS40-CP07は煌臨できない")

    // BS40-008 の煌臨は通る → 煌臨時で超・風魔神（合体ブレイヴ）を破壊する
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(ok === null, "禁止下でもBS40-008は煌臨できる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MACH), "BS40-008が場に出ている")
    assert(s.players.p2.field.combinedBraves.length === 0, "煌臨時効果で相手の合体ブレイヴを破壊した")
    assert(s.players.p2.trashCards.includes(FUMA), "破壊された超・風魔神が相手トラッシュにある")
}

console.log("=== 2. BS40-008（F25）：相手のcantUseHandCardsForPidは受けないが、自分の制約と相手の手札破棄は受ける ===")
{
    const s = game("bs40-008-timed-and-discard")
    const oppAtt = put(s, "p2", BAN_ATT, 3)
    const oppHost = put(s, "p2", VANILLA, 1)
    const brave = createInstance(BUSTER, s.turn, 0)
    oppHost.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p2.field.combinedBraves.push(brave)

    const myHost = put(s, "p1", TAURUS, 2)
    s.players.p1.hand = [MACH, GAND]
    setupAttackFlash(s, "p2", oppAtt.instanceId)

    // 相手由来の cantUseHandCardsForPid（コスト4以上使用不可）を付与
    s.timedEffects.push({
        ownerPid: "p2",
        sourceType: "spirit",
        sourceColors: ["red"],
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "cantUseHandCardsForPid", minCost: 4 } }],
    })
    assert(handCardBanned(s, "p1", GAND) !== null, "相手のcantUseHandCardsForPidでBS40-CP07は使用不可")
    assert(handCardBanned(s, "p1", MACH) === null, "相手のcantUseHandCardsForPidをBS40-008は受けない")

    // 自分由来の cantUseHandCardsForPid は受ける
    s.timedEffects.push({
        ownerPid: "p1",
        sourceType: "magic",
        sourceColors: ["red"],
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "cantUseHandCardsForPid", minCost: 4 } }],
    })
    assert(handCardBanned(s, "p1", MACH) !== null, "自分自身のcantUseHandCardsForPidはBS40-008も受ける")

    // 自分由来の制約を外せば煌臨できる
    s.timedEffects = s.timedEffects.filter((r) => r.ownerPid !== "p1")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: myHost.instanceId })
    assert(ok === null, "相手由来制約下でもBS40-008は煌臨できる")
    assert(s.players.p2.trashCards.includes(BUSTER), "煌臨時でバスター・ドラゴンを破壊した")

    // 相手の手札破棄効果（BS02-021 Lv3 アタック時）は普通に受ける
    const s2 = game("bs40-008-discard")
    const disc = put(s2, "p2", DISCARDER, 8)
    s2.players.p1.hand = [MACH]
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const atk = handleAction(s2, "p2", { type: "attack", instanceId: disc.instanceId })
    assert(atk === null, "BS02-021がアタックできる")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(MACH), "BS40-008は相手の手札破棄効果を受ける")
}

console.log("=== 3. BS40-091 セイクリッドウィング：煌臨元スピリットをノーコスト召喚（interactiveTargets選択） ===")
{
    const s = game("bs40-091-summon", true)
    const host = put(s, "p1", GAND, 3)
    host.kourinOrigins = [TAURUS, VANILLA]
    s.players.p1.hand = [WING]
    const attacker = put(s, "p2", VANILLA, 1)
    setupAttackFlash(s, "p2", attacker.instanceId)

    const res = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(res === null, "BS40-091をフラッシュで使用できる")
    assert(s.pendingChoice !== null, "煌臨元が複数あるので選択待ちになる")
    const first = s.pendingChoice!
    const pick = first.kind === "card"
        ? handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        : handleAction(s, "p1", { type: "resolveChoice", option: first.options![0]! })
    assert(pick === null, "1枚目の煌臨元（TAURUS）を選んで召喚できる")
    for (let guard = 0; guard < 10 && s.pendingChoice !== null; guard++) {
        const c = s.pendingChoice
        const step = c.kind === "card"
            ? handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
            : c.kind === "option"
              ? handleAction(s, "p1", { type: "resolveChoice", option: c.options![0]! })
              : handleAction(s, "p1", { type: "resolveChoice", instanceId: c.candidates![0]! })
        assert(step === null, `後続の選択が通る (${step ?? "ok"})`)
        if (step !== null) break
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TAURUS), "煌臨元だったTAURUSが場に出た")
    assert(host.kourinOrigins?.length === 1 && host.kourinOrigins[0] === VANILLA, "残りの煌臨元はVANILLA1枚")
}

console.log("=== 4. BS40-091：Q25532（コスト支払いで消滅した煌臨中スピリットの煌臨元は召喚不可）・Q6456（対象不可ホスト） ===")
{
    // Q25532：リザーブ0・煌臨中スピリット上に5コア。コスト5をそのスピリットから全額支払って消滅させた場合、煌臨元は召喚できない
    const s = game("bs40-091-q25532")
    s.players.p1.reserve = 0
    s.players.p1.soulCore = { zone: "trash" }
    const host = put(s, "p1", GAND, 5)
    host.kourinOrigins = [TAURUS]
    s.players.p1.hand = [WING]
    const attacker = put(s, "p2", VANILLA, 1)
    setupAttackFlash(s, "p2", attacker.instanceId)

    const res = handleAction(s, "p1", {
        type: "castMagic",
        handIndex: 0,
        timing: "flash",
        paySources: [{ instanceId: host.instanceId, count: 5 }],
    })
    assert(res === null, "コスト支払いでホストが消滅しても使用自体は解決する")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TAURUS), "Q25532：消滅したスピリットの煌臨元は召喚されない")
    assert(s.players.p1.trashCards.includes(GAND) && s.players.p1.trashCards.includes(TAURUS), "消滅したホストと煌臨元はトラッシュにある")

    // Q6456：対象に取れない【煌臨中】スピリット（BS33-040）しかいないとき使用できない
    const s2 = game("bs40-091-q6456")
    const immuneHost = put(s2, "p1", IMMUNE_ALL, 2)
    immuneHost.kourinOrigins = [TAURUS]
    s2.players.p1.hand = [WING]
    const attacker2 = put(s2, "p2", VANILLA, 1)
    setupAttackFlash(s2, "p2", attacker2.instanceId)

    const ng1 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(ng1 !== null, "Q6456：対象に取れない煌臨中スピリットしかいないため使用できない")

    // 煌臨元がマジックカードのみのときも使用できない
    const s3 = game("bs40-091-magic-only")
    const normalHost = put(s3, "p1", GAND, 2)
    normalHost.kourinOrigins = [WING]
    s3.players.p1.hand = [WING]
    const attacker3 = put(s3, "p2", VANILLA, 1)
    setupAttackFlash(s3, "p2", attacker3.instanceId)

    const ng2 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(ng2 !== null, "煌臨元がスピリットカードでないため使用できない")
}

console.log("=== 5. BS40-CP07 防衛皇ガンドバイソン：煌臨・煌臨時(コア+1 & BP+10000)・Lv2破壊時回復残存 ===")
{
    const s = game("bs40-cp07")
    const host = put(s, "p1", TAURUS, 3) // コスト8（コスト5以上）・Lv2用に3コア
    s.players.p1.hand = [GAND]
    const opp = put(s, "p2", VANILLA, 1)
    setupAttackFlash(s, "p2", opp.instanceId)
    const reserveBefore = s.players.p1.reserve

    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(ok === null, "BS40-CP07をコスト8のTAURUSに煌臨できる")
    const gand = s.players.p1.field.spirits.find((sp) => sp.cardId === GAND)!
    assert(gand !== undefined, "BS40-CP07が場にいる")
    assert(s.players.p1.reserve === reserveBefore, "ソウルコア1個をトラッシュへ置きつつボイドから+1でリザーブ差し引き0")
    assert(effectiveBp(s, "p1", gand) === 9000 + 10000, "煌臨時でLv2 BP9000 + 10000 = 19000")

    // 破壊時：煌臨元1枚を破棄して回復状態で残る
    gand.isRested = true
    destroySpirit(s, "p1", gand.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === gand.instanceId), "煌臨元を破棄してフィールドに残った")
    assert(!gand.isRested, "回復状態でフィールドに残った")
    assert((gand.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(TAURUS), "煌臨元TAURUSがトラッシュに破棄された")

    // 煌臨元が0枚の状態で再度破壊されると残れない
    destroySpirit(s, "p1", gand.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === gand.instanceId), "煌臨元が無いので破壊される")
    assert(s.players.p1.trashCards.includes(GAND), "BS40-CP07がトラッシュにある")
}

console.log("=== 6. BS40-CP08 奇術天使マルチェル：煌臨・煌臨時(1ドロー & BP+10000)・Lv2破壊時回復残存 ===")
{
    const s = game("bs40-cp08")
    const host = put(s, "p1", TAURUS, 3)
    s.players.p1.hand = [MARCHEL]
    const opp = put(s, "p2", VANILLA, 1)
    setupAttackFlash(s, "p2", opp.instanceId)

    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(ok === null, "BS40-CP08を煌臨できる")
    const marchel = s.players.p1.field.spirits.find((sp) => sp.cardId === MARCHEL)!
    assert(marchel !== undefined, "BS40-CP08が場にいる")
    assert(s.players.p1.hand.length === 1, "煌臨時で1枚ドローした")
    assert(effectiveBp(s, "p1", marchel) === 9000 + 10000, "煌臨時でLv2 BP9000 + 10000 = 19000")

    // 破壊時：煌臨元1枚を破棄して回復状態で残る
    marchel.isRested = true
    destroySpirit(s, "p1", marchel.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === marchel.instanceId), "煌臨元を破棄してフィールドに残った")
    assert(!marchel.isRested, "回復状態でフィールドに残った")
    assert((marchel.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(TAURUS), "煌臨元TAURUSが破棄された")

    // 煌臨元0枚で再破壊 → トラッシュ
    destroySpirit(s, "p1", marchel.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === marchel.instanceId), "煌臨元が無いので破壊される")
}

console.log("=== 7. BS40-RV011 マンティゴア（F16）：お互いのアタックステップでLv1/Lv2異合・剣獣をLv2扱い（Lv3は下げない） ===")
{
    const s = game("bs40-rv011-f16")
    const manti = put(s, "p1", MANTI, 1) // 異合/剣獣・素Lv1
    const lv1Kenju = put(s, "p1", TAURUS, 1) // 剣獣・素Lv1
    const lv2Kenju = put(s, "p1", TAURUS, 3) // 剣獣・素Lv2
    const lv3Kenju = put(s, "p1", TAURUS, 9) // 剣獣・素Lv3（Lv2に下げない！）
    const nonFamily = put(s, "p1", VANILLA, 1) // 別系統・素Lv1

    // メインステップ中は効かない
    s.turnPlayer = "p1"
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(currentLevel(manti).level === 1, "メインステップ中はマンティゴア自身はLv1")
    assert(currentLevel(lv1Kenju).level === 1, "メインステップ中はLv1剣獣はLv1")
    assert(currentLevel(lv3Kenju).level === 3, "メインステップ中はLv3剣獣はLv3")

    // 自分のアタックステップ
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(currentLevel(manti).level === 2, "自アタックステップでマンティゴア(素Lv1)はLv2扱い")
    assert(currentLevel(lv1Kenju).level === 2, "自アタックステップでLv1剣獣はLv2扱い")
    assert(currentLevel(lv2Kenju).level === 2, "自アタックステップでLv2剣獣はLv2のまま")
    assert(currentLevel(lv3Kenju).level === 3, "自アタックステップでLv3剣獣はLv3のまま（Lv2に下がらない）")
    assert(currentLevel(nonFamily).level === 1, "別系統のスピリットはLv1のまま")

    // 相手のアタックステップでも効く
    s.turnPlayer = "p2"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(currentLevel(manti).level === 2, "相手アタックステップでもマンティゴアはLv2扱い")
    assert(currentLevel(lv1Kenju).level === 2, "相手アタックステップでもLv1剣獣はLv2扱い")
    assert(currentLevel(lv3Kenju).level === 3, "相手アタックステップでもLv3剣獣はLv3のまま")
}

console.log("=== 8. BS40-RV011 マンティゴア：Lv2相手効果破壊時、相手1体疲労で疲労残存（条件外では残らない） ===")
{
    const s = game("bs40-rv011-revive")
    const manti = put(s, "p1", MANTI, 3) // Lv2
    const ally = put(s, "p1", TAURUS, 1) // 剣獣
    const opp1 = put(s, "p2", VANILLA, 1)
    assert(!opp1.isRested, "相手スピリットは回復状態")

    // 相手の効果で破壊 → 相手スピリット1体を疲労させて疲労状態で残る
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "剣獣スピリットが残った")
    assert(ally.isRested, "疲労状態でフィールドに残った")
    assert(opp1.isRested, "相手スピリットが疲労した")

    // 回復状態の相手スピリットがもういない → 相手効果で破壊されても残れない
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ally.instanceId), "疲労させる相手がいないので破壊される")

    // バトル破壊では残れない（相手スピリットが回復していても不可）
    opp1.isRested = false
    destroySpirit(s, "p1", manti.instanceId, "destroy", { battle: { attackerColors: ["red"] } })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === manti.instanceId), "バトル破壊では残れない")
}

console.log("すべてのチェックに合格しました 🎉（part1867）")
