// smoke パート1932（BS42 u16：BS42-013 煌星第一使徒アスガルディア・BS42-051 不思議王国アリス・BS42-087 ワンダーランド）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { kourinCheck } from "../../shared/rules/kourin"

const ASGARDIA = "BS42-013"      // 煌星第一使徒アスガルディア（赤・コスト8・2シンボル・《煌臨》手元可・アクセル）
const ALICE = "BS42-051"         // 不思議王国アリス（黄・コスト3・四道）
const WONDERLAND = "BS42-087"    // ワンダーランド（黄・ネクサス・コスト4）
const VANILLA = "BS01-002"       // ロクケラトプス（赤・コスト1・BP1000）
const RED6 = "BS01-020"          // 翼刃竜スティラノドン（赤・コスト6・BP4000）
const SHIDOU_3 = "BS03-054"      // アルカナドール・トリア（黄・コスト3・四道・BP2000）
const SHIDOU_KOURIN = "BS41-054" // 黄・コスト5・漂精/四道・《煌臨：漂精》
const NORMAL_KOURIN = "BS40-X01" // 赤・《煌臨：コスト6以上》（通常の手札煌臨のみ）
const BRAVE_C3 = "BS10-062"      // 砲凰竜フェニック・キャノン（ブレイヴ・合体条件：コスト3以上）
const DESTROY_MAGIC = "BS01-121" // フレイムダンス（赤・フラッシュ・BP4000以下1体破壊・両側対象可）
const DESTROY_6000 = "BS14-094"  // 赤・フラッシュ・BP6000以下の相手スピリット1体破壊（合体時用）
const VANISH_MAGIC = "BS01-129"  // ポイズンシュート（紫・フラッシュ・コア1個リザーブ・両側対象可）
const DESTROY_BURST = "BS14-091" // 双光気弾（バースト：相手による自分のスピリット破壊後・2ドロー）
const ON_DESTROY_SP = "BS01-032" // 紫・Lv2 BP5000・破壊時に自身を手札に戻す

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ASGARDIA).name === "煌星第一使徒アスガルディア" && getCard(ASGARDIA).cost === 8, "ASGARDIAはBS42-013")
    assert(getCard(ALICE).name === "不思議王国アリス" && getCard(ALICE).cost === 3 && getCard(ALICE).family.includes("四道"), "ALICEはBS42-051")
    assert(getCard(WONDERLAND).name === "ワンダーランド" && getCard(WONDERLAND).type === "nexus", "WONDERLANDはBS42-087")
    assert(getCard(RED6).cost === 6 && getCard(RED6).colors.includes("red"), "RED6は赤コスト6")
    assert(getCard(SHIDOU_3).family.includes("四道") && getCard(SHIDOU_3).cost === 3, "SHIDOU_3は四道コスト3")
    assert(getCard(SHIDOU_KOURIN).family.includes("四道") && getCard(SHIDOU_KOURIN).family.includes("漂精"), "SHIDOU_KOURINは漂精・四道")
    assert(getCard(BRAVE_C3).type === "brave", "BRAVE_C3はブレイヴ")
    assert(getCard(DESTROY_MAGIC).name === "フレイムダンス", "DESTROY_MAGICはフレイムダンス")
    assert(getCard(VANISH_MAGIC).name === "ポイズンシュート", "VANISH_MAGICはポイズンシュート")
    assert(getCard(DESTROY_BURST).name === "双光気弾", "DESTROY_BURSTは双光気弾")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soulCore = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (soulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, spirit: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    spirit.braveRefs = [...(spirit.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string) {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err ?? ""}`)
}

console.log("=== 1. BS42-051-e1: 煌臨対象コスト6扱い（自・相手アタックステップのみ） ===")
{
    const s = game("051-e1")
    const alice = putSpirit(s, "p1", ALICE, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [NORMAL_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }

    // メインステップではコスト3のままなのでコスト6以上煌臨の対象にならない
    s.phase = "main"
    assert(kourinCheck(s, "p1", 0, alice.instanceId, "hand") !== null, "メインステップではコスト6扱いにならない")

    // 自分のアタックステップのフラッシュで《煌臨：コスト6以上》を重ねられる
    enterAttackFlash(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: alice.instanceId })
    assert(err === null, `自分アタックステップでアリスにコスト6以上煌臨できる: ${err ?? ""}`)
    assert(alice.cardId === NORMAL_KOURIN && (alice.kourinOrigins?.length ?? 0) === 1, "アリスが煌臨元になっている")
}

{
    // 相手のアタックステップでもコスト6扱いになる
    const s = game("051-e1-opp")
    const alice = putSpirit(s, "p1", ALICE, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NORMAL_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }

    enterAttackFlash(s, "p2", oppAtk.instanceId)
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: alice.instanceId })
    assert(err === null, `相手アタックステップでもアリスにコスト6以上煌臨できる: ${err ?? ""}`)
}

console.log("=== 2. BS42-051-e2a: 相手による破壊時 → 相手バウンス（対話選択）＆自身を手元（コア→リザーブ・公開情報） ===")
{
    const s = game("051-e2a-interactive", true)
    const alice = putSpirit(s, "p1", ALICE, 2, true)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    const oppB = putSpirit(s, "p2", RED6, 1)
    s.players.p2.hand = [DESTROY_MAGIC]
    const p1ReserveBefore = s.players.p1.reserve

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "pass" })
    // p2がフレイムダンスでアリスを破壊（対話選択でアリスを指定）
    const play = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(play === null, `フレイムダンス使用が通る: ${play ?? ""}`)
    assert(s.pendingChoice?.kind === "target", "破壊対象の選択待ちに入る")
    const pickDestroy = handleAction(s, "p2", { type: "resolveChoice", instanceId: alice.instanceId })
    assert(pickDestroy === null, `破壊対象にアリスを選択できる: ${pickDestroy ?? ""}`)

    // アリスの破壊時効果でバウンス対象の選択待ちに入る
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "バウンス対象の選択待ちに入る")
    const pickBounce = handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId })
    assert(pickBounce === null, `バウンス対象にoppBを選べる: ${pickBounce ?? ""}`)
    assert(s.pendingChoice === null, "選択がすべて完了して再開した")

    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === oppA.instanceId, "選んだoppBだけが場から手札に戻った")
    assert(s.players.p2.hand.includes(RED6), "oppBが相手手札に戻っている")
    assert(s.players.p1.tegamoto.includes(ALICE), "アリスがトラッシュではなく手元に置かれた")
    assert(!s.players.p1.trashCards.includes(ALICE), "アリスはトラッシュにない")
    assert(s.players.p1.field.spirits.length === 0, "アリスが場から離れている")
    assert(s.players.p1.reserve === p1ReserveBefore + 2, `アリス上のコア2個がリザーブへ（${s.players.p1.reserve}）`)
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアもリザーブへ戻っている")

    // Q6743: 手元のカードは相手にも公開情報
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    assert(oppView.players.p1.tegamoto.includes(ALICE), "相手視点のviewForでも手元のアリスが見える（Q6743）")
}

console.log("=== 3. BS42-051-e2a: 合体ブレイヴの選択（手元に置く vs 場に残す：Q6744/Q22819） ===")
{
    // 3a: ブレイヴを手元に置くを選ぶ
    const s = game("051-e2a-brave-tegamoto", true)
    const alice = putSpirit(s, "p1", ALICE, 1)
    combineBrave(s, "p1", alice, BRAVE_C3)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [DESTROY_6000]

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p2", { type: "resolveChoice", instanceId: alice.instanceId })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.skipLabel === "残さない（手元へ）", `合体ブレイヴの行き先選択(手元へ)が出る: ${s.pendingChoice?.skipLabel ?? ""}`)
    const chooseNoKeep = handleAction(s, "p1", { type: "resolveChoice" })
    assert(chooseNoKeep === null, "ブレイヴを手元に置く選択が通る")
    assert(s.players.p1.tegamoto.includes(ALICE) && s.players.p1.tegamoto.includes(BRAVE_C3), "アリスとブレイヴの両方が手元に置かれた")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_C3), "場にブレイヴは残らない")

    // 3b: ブレイヴを場に残すを選ぶ
    const s2 = game("051-e2a-brave-keep", true)
    const alice2 = putSpirit(s2, "p1", ALICE, 1)
    combineBrave(s2, "p1", alice2, BRAVE_C3)
    const oppA2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [DESTROY_6000]

    enterAttackFlash(s2, "p2", oppA2.instanceId)
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s2.pendingChoice?.kind === "target") handleAction(s2, "p2", { type: "resolveChoice", instanceId: alice2.instanceId })
    if (s2.pendingChoice?.kind === "target") handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppA2.instanceId })
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.skipLabel === "残さない（手元へ）", "合体ブレイヴの行き先選択(手元へ)が出る(残す側)")
    const chooseKeep = handleAction(s2, "p1", { type: "resolveChoice", option: "残す" })
    assert(chooseKeep === null, "ブレイヴを場に残す選択が通る")
    assert(s2.players.p1.tegamoto.includes(ALICE) && !s2.players.p1.tegamoto.includes(BRAVE_C3), "アリスのみ手元に置かれた")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_C3), "ブレイヴがスピリット状態で場に残った")
}

console.log("=== 4. BS42-051-e2b: 相手による消滅時・自分の破壊/消滅では発火しない ===")
{
    // 相手による消滅 → バウンス＋手元
    const s = game("051-e2b-vanish", true)
    const alice = putSpirit(s, "p1", ALICE, 1)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANISH_MAGIC]

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p2", { type: "resolveChoice", instanceId: alice.instanceId })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(s.players.p1.tegamoto.includes(ALICE), "相手による消滅時もアリスが手元に置かれる")
    assert(s.players.p2.hand.includes(VANILLA), "相手による消滅時も相手スピリットが手札に戻る")
}

{
    // 自分による破壊では発火しない
    const s = game("051-e2-self-neg", true)
    const alice = putSpirit(s, "p1", ALICE, 1)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DESTROY_MAGIC]

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: alice.instanceId })
    assert(s.players.p1.trashCards.includes(ALICE) && !s.players.p1.tegamoto.includes(ALICE), "自分の効果で破壊されたアリスはトラッシュへ行き手元に行かない")
    assert(s.players.p2.field.spirits.length === 1, "相手スピリットも戻らない")
}

console.log("=== 5. BS42-051-e3a/e3b: Lv2+ 四道召喚/煌臨で1ドロー（Lv1・非四道・自身召喚は不発） ===")
{
    const s = game("051-e3")
    // 自身をLv2(3コア)で召喚しても自身ではドローしない（Q6745）
    s.players.p1.hand = [ALICE, SHIDOU_3, VANILLA]
    const deckBeforeSelf = s.players.p1.deck.length
    const summonSelf = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(summonSelf === null, `アリスをLv2で召喚できる: ${summonSelf ?? ""}`)
    assert(s.players.p1.deck.length === deckBeforeSelf, "アリス自身の召喚ではドローしない（Q6745）")

    // 他の四道スピリットを召喚 → 1ドロー
    const deckBeforeShidou = s.players.p1.deck.length
    const summonShidou = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(summonShidou === null, `他の四道スピリットを召喚できる: ${summonShidou ?? ""}`)
    assert(s.players.p1.deck.length === deckBeforeShidou - 1, "Lv2アリスがいる状態で四道召喚→1ドロー")

    // 非四道スピリット召喚 → ドローしない
    const deckBeforeVanilla = s.players.p1.deck.length
    const summonVanilla = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(summonVanilla === null, `非四道スピリットを召喚できる: ${summonVanilla ?? ""}`)
    assert(s.players.p1.deck.length === deckBeforeVanilla, "非四道召喚ではドローしない")

    // 四道スピリットが煌臨 → 1ドロー
    const host = putSpirit(s, "p1", SHIDOU_KOURIN, 1)
    s.players.p1.hand = [SHIDOU_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s, "p1", host.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const deckBeforeKourin = s.players.p1.deck.length
    const kourinRes = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kourinRes === null, `四道スピリットの煌臨が通る: ${kourinRes ?? ""}`)
    assert(s.players.p1.deck.length === deckBeforeKourin - 1, "Lv2アリスがいる状態で四道煌臨→1ドロー")
}

{
    // Lv1アリスでは四道召喚してもドローしない
    const s = game("051-e3-lv1")
    putSpirit(s, "p1", ALICE, 1)
    s.players.p1.hand = [SHIDOU_3]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.deck.length === deckBefore, "Lv1アリスでは四道召喚してもドローしない")
}

console.log("=== 6. BS42-087-e1: ワンダーランド（アタックステップ中・相手の破壊で四道を手元へ＋バースト不発/辞退時はトラッシュ＋バースト発動） ===")
{
    // 6a: 承諾 → 手元に置く・コア→リザーブ・合体ブレイヴ選択・相手破壊後バースト不発（Q22820）
    const s = game("087-e1-accept", true)
    putNexus(s, "p1", WONDERLAND, 0)
    const shidou = putSpirit(s, "p1", SHIDOU_3, 2, true)
    combineBrave(s, "p1", shidou, BRAVE_C3)
    placeBurst(s, "p1", DESTROY_BURST)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [DESTROY_6000]
    const reserveBefore = s.players.p1.reserve

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p2", { type: "resolveChoice", instanceId: shidou.instanceId })

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "ワンダーランドの任意確認が出る")
    const optLabel = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[0] : undefined
    assert(optLabel !== undefined, "ワンダーランドの確認選択肢がある")
    if (optLabel !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: optLabel })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.skipLabel === "残さない（手元へ）", "ワンダーランドで手元に行く際もブレイヴ選択が出る")
    handleAction(s, "p1", { type: "resolveChoice" })

    assert(s.pendingChoice === null, "手元に置いたため破壊後バーストの選択は出ない（Q22820）")
    assert(s.players.p1.tegamoto.includes(SHIDOU_3) && s.players.p1.tegamoto.includes(BRAVE_C3), "四道スピリットとブレイヴが手元に置かれた")
    assert(!s.players.p1.trashCards.includes(SHIDOU_3), "トラッシュには置かれない")
    assert(s.players.p1.reserve === reserveBefore + 2 && s.players.p1.soulCore?.zone === "reserve", "コアとソウルコアがリザーブへ")
    assert(s.players.p1.burst === DESTROY_BURST, "破壊後バーストは未発動のまま伏せられている（Q22820）")
}

{
    // 6b: 辞退 → トラッシュへ行き、破壊後バーストが発動可能になる
    const s = game("087-e1-decline", true)
    putNexus(s, "p1", WONDERLAND, 0)
    const shidou = putSpirit(s, "p1", SHIDOU_3, 1)
    placeBurst(s, "p1", DESTROY_BURST)
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [DESTROY_MAGIC]

    enterAttackFlash(s, "p2", oppA.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") handleAction(s, "p2", { type: "resolveChoice", instanceId: shidou.instanceId })

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "ワンダーランドの確認が出る（辞退ケース）")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.trashCards.includes(SHIDOU_3) && !s.players.p1.tegamoto.includes(SHIDOU_3), "辞退時はトラッシュに置かれる")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "トラッシュに置かれたので破壊後バーストの発動確認が出る")
}

{
    // 6c: 非四道・メインステップ・自分の破壊では発火しない
    const s1 = game("087-e1-neg-family", true)
    putNexus(s1, "p1", WONDERLAND, 0)
    const nonShidou = putSpirit(s1, "p1", VANILLA, 1)
    const oppA = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = [DESTROY_MAGIC]
    enterAttackFlash(s1, "p2", oppA.instanceId)
    handleAction(s1, "p1", { type: "pass" })
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s1.pendingChoice?.kind === "target") handleAction(s1, "p2", { type: "resolveChoice", instanceId: nonShidou.instanceId })
    assert(s1.pendingChoice === null && s1.players.p1.trashCards.includes(VANILLA), "非四道ではワンダーランドは発火しない")

    const s2 = game("087-e1-neg-main", true)
    putNexus(s2, "p1", WONDERLAND, 0)
    const shidou2 = putSpirit(s2, "p1", SHIDOU_3, 1)
    s2.players.p1.hand = [DESTROY_MAGIC]
    s2.phase = "main"
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s2.pendingChoice?.kind === "target") handleAction(s2, "p1", { type: "resolveChoice", instanceId: shidou2.instanceId })
    assert(s2.pendingChoice === null && s2.players.p1.trashCards.includes(SHIDOU_3), "メインステップ・自分の破壊では発火しない")
}

console.log("=== 7. BS42-087-e2: Lv2 相手アタックステップに2シンボル以上のライフ減少を1に制限 ===")
{
    // Lv2: 2シンボルのアスガルディアの攻撃でライフは1しか減らない
    const s = game("087-e2-lv2")
    putNexus(s, "p1", WONDERLAND, 1)
    const bigAttacker = putSpirit(s, "p2", ASGARDIA, 1)
    const lifeBefore = s.players.p1.life

    enterAttackFlash(s, "p2", bigAttacker.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const take = handleAction(s, "p1", { type: "takeLife" })
    assert(take === null, `ライフ受けが通る: ${take ?? ""}`)
    assert(s.players.p1.life === lifeBefore - 1, `Lv2ワンダーランドで2シンボル攻撃のライフ減少が1に制限される（${s.players.p1.life}）`)
}

{
    // Lv1: 制限されない（2点減る）
    const s = game("087-e2-lv1")
    putNexus(s, "p1", WONDERLAND, 0)
    const bigAttacker = putSpirit(s, "p2", ASGARDIA, 1)
    const lifeBefore = s.players.p1.life

    enterAttackFlash(s, "p2", bigAttacker.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === lifeBefore - 2, `Lv1ワンダーランドでは2点そのまま減る（${s.players.p1.life}）`)
}

console.log("=== 8. BS42-013-e2: アクセル（BP12000以下全破壊・破壊時効果を発揮させない・使用後手元へ） ===")
{
    const s = game("013-accel")
    const atk = putSpirit(s, "p1", RED6, 1)
    putSpirit(s, "p2", ON_DESTROY_SP, 3) // Lv2 BP5000・破壊時手札戻し持ち
    putSpirit(s, "p2", VANILLA, 1)       // BP1000
    const oppBig = putSpirit(s, "p2", ASGARDIA, 4) // Lv2 BP15000（対象外）
    s.players.p1.hand = [ASGARDIA]

    enterAttackFlash(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const accelRes = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-013-e2" })
    assert(accelRes === null, `アスガルディアのアクセルが使える: ${accelRes ?? ""}`)

    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.instanceId === oppBig.instanceId, "BP12000以下のみ破壊されBP15000は残る")
    assert(s.players.p2.trashCards.includes(ON_DESTROY_SP) && !s.players.p2.hand.includes(ON_DESTROY_SP), "破壊時効果は発揮されず手札に戻らずトラッシュへ行く")
    assert(s.players.p2.trashCards.includes(VANILLA), "BP1000も破壊された")
    assert(s.players.p1.tegamoto.includes(ASGARDIA) && s.players.p1.hand.length === 0, "アクセル使用後にアスガルディアが手元に置かれた")
}

console.log("=== 9. BS42-013-e1: 手元から《煌臨》・通常煌臨は手元不可・手札煌臨も引き続き可 ===")
{
    const s = game("013-kourin-tegamoto")
    const red6 = putSpirit(s, "p1", RED6, 1)
    const red1 = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = [ASGARDIA, NORMAL_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }

    enterAttackFlash(s, "p1", red6.instanceId)
    handleAction(s, "p2", { type: "pass" })

    // UIヘルパ tegamotoUsageOptions の判定確認
    const optsAsgardia = tegamotoUsageOptions(s, "p1", 0)
    assert(optsAsgardia.some((o) => o.kind === "kourin" && o.usable), "手元のアスガルディアには有効な煌臨選択肢が出る")
    const optsNormal = tegamotoUsageOptions(s, "p1", 1)
    assert(!optsNormal.some((o) => o.kind === "kourin"), "手元の通常煌臨カードには煌臨選択肢が出ない")

    // 通常煌臨カードは手元から煌臨できない
    const badNormal = handleAction(s, "p1", { type: "kourin", handIndex: 1, targetInstanceId: red6.instanceId, fromTegamoto: true })
    assert(badNormal !== null, "通常煌臨カードを手元から煌臨しようとすると拒否される")

    // コスト6未満（赤コスト1）には手元からも煌臨できない
    const badTarget = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red1.instanceId, fromTegamoto: true })
    assert(badTarget !== null, "条件外のスピリット（赤コスト1）には手元から煌臨できない")

    // 赤コスト6に対して手元から煌臨できる
    const okTegamoto = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red6.instanceId, fromTegamoto: true })
    assert(okTegamoto === null, `手元からアスガルディアを煌臨できる: ${okTegamoto ?? ""}`)
    assert(red6.cardId === ASGARDIA, "赤コスト6の上にアスガルディアが重なった")
    assert(red6.kourinOrigins?.includes(RED6) === true, "元の赤コスト6が煌臨元になっている")
    assert(!s.players.p1.tegamoto.includes(ASGARDIA), "手元からアスガルディアが移動した")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアがトラッシュに置かれた")

    // ソウルコアがトラッシュにあるときは手元から2枚目を煌臨できない
    s.players.p1.tegamoto.push(ASGARDIA)
    const red6b = putSpirit(s, "p1", RED6, 1)
    const noSoul = handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.tegamoto.length - 1, targetInstanceId: red6b.instanceId, fromTegamoto: true })
    assert(noSoul !== null, "ソウルコアがトラッシュにあるときは手元から煌臨できない")
}

{
    // 手札からの《煌臨》も従来どおり動作する
    const s = game("013-kourin-hand")
    const red6 = putSpirit(s, "p1", RED6, 1)
    s.players.p1.hand = [ASGARDIA]
    s.players.p1.soulCore = { zone: "reserve" }

    enterAttackFlash(s, "p1", red6.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const okHand = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red6.instanceId })
    assert(okHand === null, `手札からのアスガルディア煌臨も通る: ${okHand ?? ""}`)
    assert(red6.cardId === ASGARDIA && s.players.p1.hand.length === 0, "手札から正常に煌臨した")
}

console.log("すべてのチェックに合格しました 🎉（part1932）")
