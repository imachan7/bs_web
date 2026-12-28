// smoke パート1943（BS43 u14c：BS43-X03 忍煌龍ジークフリード・児雷也【煌空蝉】・BS43_PARTS.md §7.3・Q7033〜Q7042）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { spiritHasKeywordOrLabel } from "../../shared/rules/keywordState"

const JIRAIYA = "BS43-X03" // 忍煌龍ジークフリード・児雷也（緑・コスト9・Lv1:1/10000 Lv2:3/13000 Lv3:4/16000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP2000）
const COST7_SP = "BS01-023" // 原始鳥フェニキオス（赤・コスト7・Lv1 BP5000）
const DRAW_SP = "BS01-038" // スケル・バイパー（紫・コスト4・Lv1 BP3000・召喚時1ドロー）
const IMMUNE_SP = "BS32-033" // 機巧軍師シモカゼ（白・コスト5・相手スピリット/マジック耐性）
const BRAVE = "BS32-059" // 亀甲獣カブトガメ（白・ブレイヴ・コスト4）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・召喚条件：赤スピリット1体以上）
const BOUNCE_MAGIC = "BS01-146" // ドリームリボン（白・フラッシュ：相手スピリット1体を手札に戻す）
const EXHAUST_MAGIC = "BS01-134" // バインディングソーン（緑・フラッシュ：相手スピリット1体を疲労させる）
const AURA_NEXUS = "BS01-102" // 主無き古城（紫・ネクサス・常時BP+1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JIRAIYA).name === "忍煌龍ジークフリード・児雷也" && getCard(JIRAIYA).cost === 9, "JIRAIYAは忍煌龍ジークフリード・児雷也")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(COST7_SP).name === "原始鳥フェニキオス" && getCard(COST7_SP).cost === 7, "COST7_SPはコスト7")
    assert(getCard(DRAW_SP).name === "スケル・バイパー" && getCard(DRAW_SP).type === "spirit", "DRAW_SPはスケル・バイパー")
    assert(getCard(IMMUNE_SP).name === "機巧軍師シモカゼ" && getCard(IMMUNE_SP).type === "spirit", "IMMUNE_SPは機巧軍師シモカゼ")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(BOUNCE_MAGIC).name === "ドリームリボン" && getCard(BOUNCE_MAGIC).type === "magic", "BOUNCE_MAGICはドリームリボン")
    assert(getCard(EXHAUST_MAGIC).name === "バインディングソーン" && getCard(EXHAUST_MAGIC).type === "magic", "EXHAUST_MAGICはバインディングソーン")
}

function setup(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startAttackFlash(s: GameState, attacker: CardInstance, flashHolder: PlayerId): void {
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    if (flashHolder === "p1") {
        act(s, "p2", { type: "pass" })
    }
}

function castFlashMagic(s: GameState, caster: PlayerId, cardId: string): void {
    s.players[caster].hand.push(cardId)
    const idx = s.players[caster].hand.length - 1
    act(s, caster, { type: "castMagic", handIndex: idx, timing: "flash" })
}

function pickKourinOption(s: GameState, pid: PlayerId, nameSubstr: string): void {
    assert(s.pendingChoice !== null && s.pendingChoice.pid === pid, `【煌空蝉】確認が${pid}に出る (actual=${s.pendingChoice?.pid})`)
    const opt = s.pendingChoice!.options?.find((o) => o.includes(nameSubstr))
    assert(opt !== undefined, `選択肢に「${nameSubstr}」が含まれる (opts=${JSON.stringify(s.pendingChoice?.options)})`)
    act(s, pid, { type: "resolveChoice", option: opt! })
}

function paySummonCoreFromReserve(s: GameState, pid: PlayerId): void {
    if (s.pendingChoice && s.pendingChoice.pid === pid && s.pendingChoice.effectCostPay) {
        const opt = s.pendingChoice.options?.[0]
        act(s, pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}), paySources: [] })
    }
}

console.log("=== 1. 節1（BS43-X03-e1）：《煌臨：コスト6以上》動く場面・動かない場面 ===")
{
    const s = setup("e1-ok", true)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const host = putSpirit(s, "p2", COST7_SP, 2)
    s.players.p2.hand.push(JIRAIYA)
    startAttackFlash(s, attacker, "p2")

    const err = handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `相手アタックステップのフラッシュでコスト7スピリットに《煌臨》できる (err=${err})`)
    const onField = s.players.p2.field.spirits.find((x) => x.cardId === JIRAIYA)
    assert(onField !== undefined, "児雷也がフィールドに重なった")
    assert((onField?.kourinOrigins ?? []).includes(COST7_SP), "元のコスト7スピリットが煌臨元カードに入った")
    assert(s.players.p2.soulCore?.zone === "trash", "ソウルコアがトラッシュに置かれた")

    // 動かない場面：コスト1スピリットには《煌臨》できない
    const s2 = setup("e1-ng-cost", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const small = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand.push(JIRAIYA)
    startAttackFlash(s2, atk2, "p2")
    const err2 = handleAction(s2, "p2", { type: "kourin", handIndex: 0, targetInstanceId: small.instanceId })
    assert(err2 !== null, "コスト1スピリットには《煌臨：コスト6以上》できない")

    // 動かない場面：メインステップでは《煌臨》できない
    const s3 = setup("e1-ng-phase", true)
    const host3 = putSpirit(s3, "p1", COST7_SP, 2)
    s3.players.p1.hand.push(JIRAIYA)
    const err3 = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId })
    assert(err3 !== null, "メインステップでは《煌臨》できない")
}

console.log("=== 2. 節2（BS43-X03-e2）：フラッシュで煌臨元追加→回復／0枚なら回復しない ===")
{
    const s = setup("e2-ok", true)
    const jiraiya = putSpirit(s, "p1", JIRAIYA, 1)
    const ally1 = putSpirit(s, "p1", VANILLA, 1)
    const ally2 = putSpirit(s, "p1", DRAW_SP, 1)
    startAttackFlash(s, jiraiya, "p1")
    assert(jiraiya.isRested, "アタックにより児雷也は疲労している")

    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: jiraiya.instanceId, effectId: "BS43-X03-e2" })
    assert(err === null, `アタックステップのフラッシュでBS43-X03-e2を起動できる (err=${err})`)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "煌臨元に追加するスピリット選択が出る")
    const candIds = s.pendingChoice?.candidates ?? []
    assert(!candIds.includes(jiraiya.instanceId), "自身は煌臨元追加の候補に入らない")
    act(s, "p1", { type: "resolveChoice", instanceId: ally1.instanceId })
    if (s.pendingChoice !== null) {
        act(s, "p1", { type: "resolveChoice", instanceId: ally2.instanceId })
    }
    if (s.pendingChoice !== null) {
        act(s, "p1", { type: "resolveChoice" })
    }
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.instanceId === jiraiya.instanceId, "追加した2体がフィールドから消えた")
    assert((jiraiya.kourinOrigins ?? []).length === 2, "煌臨元カードが2枚追加された")
    assert(!jiraiya.isRested, "追加したので児雷也が回復した")

    // 0枚選択（断る）：回復しない
    const s2 = setup("e2-zero", true)
    const j2 = putSpirit(s2, "p1", JIRAIYA, 1)
    putSpirit(s2, "p1", VANILLA, 1)
    startAttackFlash(s2, j2, "p1")
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: j2.instanceId, effectId: "BS43-X03-e2" })
    assert(err2 === null, "e2起動成功")
    if (s2.pendingChoice !== null) {
        act(s2, "p1", { type: "resolveChoice" })
    }
    assert((j2.kourinOrigins ?? []).length === 0, "0枚選択で煌臨元は増えない")
    assert(j2.isRested, "追加していないので児雷也は回復しない")

    // メインステップでは起動できない
    const s3 = setup("e2-main", true)
    const j3 = putSpirit(s3, "p1", JIRAIYA, 1)
    putSpirit(s3, "p1", VANILLA, 1)
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: j3.instanceId, effectId: "BS43-X03-e2" })
    assert(err3 !== null, "メインステップではBS43-X03-e2を起動できない")
}

console.log("=== 3. 節3（BS43-X03-e3）：【煌空蝉】バウンス・疲労・破壊の対象変更 ===")
{
    // 3a. バウンス（ドリームリボン）
    const s = setup("e3-bounce", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const jiraiya = putSpirit(s, "p2", JIRAIYA, 3, [VANILLA])
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", BOUNCE_MAGIC)
    pickKourinOption(s, "p2", "ロクケラトプス")
    paySummonCoreFromReserve(s, "p2")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === jiraiya.instanceId), "児雷也は手札に戻らずフィールドに残る")
    assert(s.players.p2.hand.includes(VANILLA), "召喚された煌臨元スピリットが対象変更で手札に戻された")
    assert((jiraiya.kourinOrigins ?? []).length === 0, "煌臨元から抜けた")

    // 3b. 疲労（バインディングソーン）
    const s2 = setup("e3-exhaust", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3, [VANILLA])
    startAttackFlash(s2, atk2, "p1")
    castFlashMagic(s2, "p1", EXHAUST_MAGIC)
    pickKourinOption(s2, "p2", "ロクケラトプス")
    paySummonCoreFromReserve(s2, "p2")
    const summoned2 = s2.players.p2.field.spirits.find((x) => x.cardId === VANILLA)
    assert(!j2.isRested, "児雷也は疲労しない")
    assert(summoned2 !== undefined && summoned2.isRested, "召喚された煌臨元スピリットだけが疲労した")

    // 3c. 破壊（BP15000以下破壊）
    const s3 = setup("e3-destroy", true)
    const src3 = putSpirit(s3, "p1", COST7_SP, 1)
    const j3 = putSpirit(s3, "p2", JIRAIYA, 3, [VANILLA])
    resolveAction(s3, "p1", src3, { type: "destroy", count: 1, filter: { maxBp: 15000 } })
    pickKourinOption(s3, "p2", "ロクケラトプス")
    paySummonCoreFromReserve(s3, "p2")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === j3.instanceId), "児雷也は破壊されず残る")
    assert(s3.players.p2.trashCards.includes(VANILLA), "召喚された煌臨元スピリットが破壊されてトラッシュへ")
}

console.log("=== 4. Q7037：耐性持ち／対象条件不一致への付け替えは不発になり元に戻らない ===")
{
    // 4a. マジック耐性持ち（機巧軍師シモカゼ）へ付け替え
    const s = setup("q7037-immune", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const j = putSpirit(s, "p2", JIRAIYA, 3, [IMMUNE_SP])
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", BOUNCE_MAGIC)
    pickKourinOption(s, "p2", "機巧軍師シモカゼ")
    paySummonCoreFromReserve(s, "p2")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === j.instanceId), "児雷也は場に残る")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === IMMUNE_SP), "耐性持ちシモカゼもバウンスされず場に残る")

    // 4b. 対象条件不一致（緑スピリット限定破壊を赤スピリットへ付け替え）
    const s2 = setup("q7037-mismatch", true)
    const src2 = putSpirit(s2, "p1", COST7_SP, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3, [VANILLA])
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1, filter: { color: "green" } })
    pickKourinOption(s2, "p2", "ロクケラトプス")
    paySummonCoreFromReserve(s2, "p2")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === j2.instanceId), "児雷也は破壊されない（元に戻らない）")
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "条件不一致の赤スピリットも破壊されず場に残る")
}

console.log("=== 5. Q7036：直接合体ブレイヴ・アルティメットは変更不可／スピリット状態ブレイヴは変更可 ===")
{
    // 5a. 直接合体ブレイヴ → 対象変更されず児雷也が疲労する
    const s = setup("q7036-brave-combine", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const j = putSpirit(s, "p2", JIRAIYA, 3, [BRAVE])
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", EXHAUST_MAGIC)
    pickKourinOption(s, "p2", "亀甲獣カブトガメ")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "target", "ブレイヴの直接合体先選択が出る")
    assert(s.pendingChoice!.candidates.includes(j.instanceId), "児雷也が合体先の候補に入る")
    act(s, "p2", { type: "resolveChoice", instanceId: j.instanceId })
    answerCoreLevel(s, "p2") // 直接合体でも置くコアを選ぶ（#2358）
    assert((j.braveRefs ?? []).length === 1, "ブレイヴが直接合体した")
    assert(j.isRested, "直接合体のため対象変更されず、児雷也が疲労した")

    // 5b. スピリット状態ブレイヴ → 対象変更されブレイヴ側が疲労する
    const s2 = setup("q7036-brave-spirit", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3, [BRAVE])
    startAttackFlash(s2, atk2, "p1")
    castFlashMagic(s2, "p1", EXHAUST_MAGIC)
    pickKourinOption(s2, "p2", "亀甲獣カブトガメ")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target" && s2.pendingChoice.optional, "合体せずスピリット状態で出す選択ができる")
    act(s2, "p2", { type: "resolveChoice" })
    paySummonCoreFromReserve(s2, "p2")
    const braveSpirit = s2.players.p2.field.spirits.find((x) => x.cardId === BRAVE)
    assert(braveSpirit !== undefined && braveSpirit.isRested, "スピリット状態のブレイヴに対象変更され疲労した")
    assert(!j2.isRested, "児雷也は疲労していない")

    // 5c. アルティメット → 召喚はできるが対象変更されない
    const s3 = setup("q7036-ultimate", true)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    putSpirit(s3, "p2", VANILLA, 1) // 赤スピリット1体以上（アルティメット召喚条件）
    const j3 = putSpirit(s3, "p2", JIRAIYA, 3, [ULTIMATE])
    startAttackFlash(s3, atk3, "p1")
    castFlashMagic(s3, "p1", EXHAUST_MAGIC)
    if (s3.pendingChoice?.pid === "p1") {
        act(s3, "p1", { type: "resolveChoice", instanceId: j3.instanceId })
    }
    pickKourinOption(s3, "p2", "アルティメット・ドラグサウルス")
    paySummonCoreFromReserve(s3, "p2")
    assert(s3.players.p2.field.ultimates.some((x) => x.cardId === ULTIMATE), "アルティメットが召喚された")
    assert(j3.isRested, "アルティメットへは対象変更されず児雷也が疲労した")
}

console.log("=== 6. Q7038：児雷也からコアを取ってLv1に下がる／消滅した場合は対象変更されない ===")
{
    // 6a. Lv1に下がる（児雷也3コア・リザーブ0から1コア取って召喚 → 児雷也Lv1）
    const s = setup("q7038-lv1", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const j = putSpirit(s, "p2", JIRAIYA, 3, [VANILLA])
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 1
    s.players.p2.soulCore = { zone: "trash" }
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", BOUNCE_MAGIC)
    pickKourinOption(s, "p2", "ロクケラトプス")
    assert(s.pendingChoice !== null && s.pendingChoice.effectCostPay !== undefined, "維持コア選択が出る")
    const lv1Opt = s.pendingChoice!.options![0]!
    act(s, "p2", { type: "resolveChoice", option: lv1Opt, paySources: [{ instanceId: j.instanceId, count: 1 }] })
    assert(s.players.p2.hand.includes(JIRAIYA), "Lv1に下がったため対象変更されず児雷也が手札に戻された")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "召喚された煌臨元スピリットは場に残る")

    // 6b. 消滅する（児雷也3コアをすべて移動 → 児雷也消滅、煌臨元スピリットは召喚完了しバウンスされない）
    const s2 = setup("q7038-deplete", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3, [VANILLA])
    s2.players.p2.reserve = 0
    s2.players.p2.trashCores = 1
    s2.players.p2.soulCore = { zone: "trash" }
    startAttackFlash(s2, atk2, "p1")
    castFlashMagic(s2, "p1", BOUNCE_MAGIC)
    pickKourinOption(s2, "p2", "ロクケラトプス")
    assert(s2.pendingChoice !== null && s2.pendingChoice.effectCostPay !== undefined, "消滅ルートの維持コア選択が出る")
    const depOpt = s2.pendingChoice!.options!.find((o) => o.includes("3個")) ?? s2.pendingChoice!.options![s2.pendingChoice!.options!.length - 1]!
    act(s2, "p2", { type: "resolveChoice", option: depOpt, paySources: [{ instanceId: j2.instanceId, count: 3 }] })
    assert(s2.players.p2.trashCards.includes(JIRAIYA), "児雷也は消滅してトラッシュへ")
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "召喚された煌臨元スピリットは対象変更されず場に残る")
    assert(!s2.players.p2.hand.includes(VANILLA), "バウンスの対象になっていない")
}

console.log("=== 7. Q7039・Q7040：召喚時効果は変更後の効果のあとで発揮／破壊されたら発揮しない ===")
{
    // 7a. 疲労（バインディングソーン）→ 疲労したあと召喚時1ドローが発揮する
    const s = setup("q7039-after", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const j = putSpirit(s, "p2", JIRAIYA, 3, [DRAW_SP])
    const handBefore = s.players.p2.hand.length
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", EXHAUST_MAGIC)
    pickKourinOption(s, "p2", "スケル・バイパー")
    paySummonCoreFromReserve(s, "p2")
    const drawSp = s.players.p2.field.spirits.find((x) => x.cardId === DRAW_SP)
    assert(drawSp !== undefined && drawSp.isRested, "スケル・バイパーが対象変更で疲労した")
    assert(s.players.p2.hand.length === handBefore + 1, "疲労解決後にスケル・バイパーの召喚時1ドローが発揮した")

    // 7b. 破壊（BP15000以下破壊）→ 破壊されたので召喚時1ドローは発揮しない
    const s2 = setup("q7040-destroyed", true)
    const src2 = putSpirit(s2, "p1", COST7_SP, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3, [DRAW_SP])
    const handBefore2 = s2.players.p2.hand.length
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1, filter: { maxBp: 15000 } })
    pickKourinOption(s2, "p2", "スケル・バイパー")
    paySummonCoreFromReserve(s2, "p2")
    assert(s2.players.p2.trashCards.includes(DRAW_SP), "スケル・バイパーが対象変更で破壊された")
    assert(s2.players.p2.hand.length === handBefore2, "破壊されたので召喚時1ドローは発揮しない（Q7040）")
}

console.log("=== 8. 発火しない場面（Lv1・煌臨元なし・断る・常時効果 Q7041）とラベル参照 ===")
{
    // 8a. Lv1では確認が出ない＋ラベル参照もfalse（Lv2ならtrue）
    const s = setup("ng-lv1", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const j = putSpirit(s, "p2", JIRAIYA, 1, [VANILLA])
    assert(!spiritHasKeywordOrLabel(s, "p2", j, "kouutsusemi"), "Lv1では【煌空蝉】ラベルなし")
    startAttackFlash(s, atk, "p1")
    castFlashMagic(s, "p1", EXHAUST_MAGIC)
    assert(s.pendingChoice === null, "Lv1では【煌空蝉】の確認が出ない")
    assert(j.isRested, "そのまま児雷也が疲労する")

    // 8b. 煌臨元なしでは確認が出ない（Lv2ラベルはtrue）
    const s2 = setup("ng-no-origin", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const j2 = putSpirit(s2, "p2", JIRAIYA, 3)
    assert(spiritHasKeywordOrLabel(s2, "p2", j2, "kouutsusemi"), "Lv2では【煌空蝉】ラベルあり")
    startAttackFlash(s2, atk2, "p1")
    castFlashMagic(s2, "p1", EXHAUST_MAGIC)
    assert(s2.pendingChoice === null, "煌臨元なしでは【煌空蝉】の確認が出ない")
    assert(j2.isRested, "そのまま児雷也が疲労する")

    // 8c. 断る（任意）
    const s3 = setup("ng-decline", true)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    const j3 = putSpirit(s3, "p2", JIRAIYA, 3, [VANILLA])
    startAttackFlash(s3, atk3, "p1")
    castFlashMagic(s3, "p1", EXHAUST_MAGIC)
    assert(s3.pendingChoice !== null && s3.pendingChoice.pid === "p2", "確認が出る")
    act(s3, "p2", { type: "resolveChoice" })
    assert(j3.isRested, "断ると児雷也がそのまま疲労する")
    assert((j3.kourinOrigins ?? []).length === 1, "煌臨元は減らない")

    // 8d. 常時効果（Q7041）では【煌空蝉】は確認を出さない
    const s4 = setup("q7041-continuous", true)
    const nexus = createInstance(AURA_NEXUS, s4.turn, 0)
    s4.players.p1.field.nexuses.push(nexus)
    putSpirit(s4, "p2", JIRAIYA, 3, [VANILLA])
    refreshLevelAsOverrides(s4)
    assert(s4.pendingChoice === null, "常時効果では【煌空蝉】の確認が出ない（Q7041）")
}

console.log("すべてのチェックに合格しました 🎉（part1943）")
