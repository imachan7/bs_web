// smoke パート1601（段4 手札からのフラッシュ召喚: BS39-X03 超・十二神皇ゲイル・フェニックスZ・SD35-X01 卯の十二神皇ミストラル・ビット）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    enableSoulCore,
    getCard,
    giveTimed,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { spiritHasLabeledKeyword } from "../../shared/rules/keywordState"
import { unblockableReason } from "../../shared/block"

const GALE = "BS39-X03" // 超・十二神皇ゲイル・フェニックスZ（緑・スピリット・コスト7・軽減GGG・神皇/爪鳥・Lv1(1)/Lv2(3)）
const MISTRAL = "SD35-X01" // 卯の十二神皇ミストラル・ビット（緑・スピリット・コスト5・軽減GGGG・神皇/遊精/爪鳥・Lv1(1)/Lv2(2)/Lv3(4)）
const FALCON = "BS35-029" // 乙騎士エウロス・ファルコン（緑・スピリット・コスト4・十冠/爪鳥）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const ULTI = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const SOKU_FREE = "BS19-087" // 【神速】の召喚コストを0にするネクサス（【神速】扱いしない確認用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GALE).name === "超・十二神皇ゲイル・フェニックスZ" && getCard(GALE).type === "spirit" && getCard(GALE).cost === 7, "BS39-X03の基本値")
    assert(getCard(MISTRAL).name === "卯の十二神皇ミストラル・ビット" && getCard(MISTRAL).type === "spirit" && getCard(MISTRAL).cost === 5, "SD35-X01の基本値")
    assert(getCard(FALCON).name === "乙騎士エウロス・ファルコン" && getCard(FALCON).colors.includes("green"), "BS35-029は緑の十冠スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はバニラ")
    assert(getCard(ULTI).type === "ultimate", "BS24-058はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function seal(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が成功する: ${err ?? ""}`)
    assert(s.isFlashTiming, "アタック時のフラッシュタイミングに入る")
}

console.log("=== 1. BS39-X03 ①【雷神速】成立（封印中・お互いのアタックステップ・コスト4軽減可・フィールドコア可・【神速】扱いしない） ===")
{
    // 1a: 相手アタックステップのフラッシュで、緑シンボル1軽減（4-1=3）＋フィールドコア支払いで召喚できる
    const s = game("gale-raishinsoku-opp")
    seal(s, "p1")
    const greenAlly = put(s, "p1", FALCON, 4)
    const oppAtk = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [GALE]
    s.players.p1.reserve = 2 // 召喚コスト3のうち2をフィールドから、1をリザーブから、乗せるコア1をリザーブから払う
    enterAttackFlash(s, "p2", oppAtk.instanceId)
    assert(s.priorityPlayer === "p1", "防御側 p1 にフラッシュ優先権がある")
    assert(effectiveCost(s, "p1", getCard(GALE)) === 3, "封印中のフラッシュ時はコスト4から緑1軽減で3になる（Q6287）")
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.kind === "summon"), "handUsageOptions に summon が出る")
    const err = handleAction(s, "p1", {
        type: "summon", mode: { kind: "flashSummon", effectId: "BS39-X03-e1" },
        handIndex: 0,
        paySources: [{ instanceId: greenAlly.instanceId, count: 2 }],
        cores: 1,
    })
    assert(err === null, `【雷神速】でフィールドコア込みのフラッシュ召喚が通る: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GALE), "ゲイル・フェニックスZが場に出る")
    assert(greenAlly.cores === 2, "フィールドから2コア支払われた")
    assert(s.players.p1.reserve === 0, "リザーブから残りコスト1＋上に置く1の計2コア支払われた")
    assert(s.summoningBySoku === undefined, "【雷神速】は【神速】扱いしない（Q6291）")

    // 1b: 自分のアタックステップのフラッシュでも召喚でき、BS19-087（【神速】コスト0）は効かない（Q6291）
    // BS19-087 は緑ネクサスなので緑軽減1だけは効く（4-1=3、0コストにはならない）
    const s2 = game("gale-raishinsoku-own-no-soku")
    seal(s2, "p1")
    put(s2, "p1", SOKU_FREE, 1)
    const myAtk = put(s2, "p1", VANILLA, 2)
    s2.players.p1.hand = [GALE]
    s2.players.p1.reserve = 6
    enterAttackFlash(s2, "p1", myAtk.instanceId)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2がフラッシュパス")
    assert(s2.priorityPlayer === "p1", "攻撃側 p1 にフラッシュ優先権が回る")
    assert(effectiveCost(s2, "p1", getCard(GALE)) === 3, "【神速】コスト0効果の対象外なので4-緑1軽減=3のまま（Q6291）")
    const err2 = handleAction(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS39-X03-e1" }, handIndex: 0, cores: 1 })
    assert(err2 === null, `自アタックステップでも【雷神速】で召喚できる: ${err2 ?? ""}`)
    assert(s2.players.p1.reserve === 2, "コスト3＋乗せる1＝4コア消費（0コストにならない）")
}

console.log("=== 2. BS39-X03 ①【雷神速】不成立（未封印・メインステップ通常召喚はコスト7） ===")
{
    const s = game("gale-raishinsoku-fail")
    const oppAtk = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [GALE]
    // メインステップ通常召喚時は封印中でもコスト7のまま
    s.turnPlayer = "p1"
    s.phase = "main"
    seal(s, "p1")
    assert(effectiveCost(s, "p1", getCard(GALE)) === 7, "メインステップは封印中でも通常コスト7")
    // 未封印にしてアタックステップへ
    s.players.p1.soulCore = { zone: "reserve" }
    const galeOnField = put(s, "p1", GALE, 1)
    assert(!spiritHasLabeledKeyword(s, "p1", galeOnField, "raishinsoku"), "未封印のとき【雷神速】ラベルを持たない（Q6291）")
    enterAttackFlash(s, "p2", oppAtk.instanceId)
    assert(!handUsageOptions(s, "p1", 0).some((o) => o.kind === "summon" && (o.usable || o.usableField)), "未封印のときは handUsageOptions の summon が使えない")
    const bad = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(bad !== null, "未封印のときはアタックフラッシュ召喚が拒否される")
}

console.log("=== 3. BS39-X03 ②【封印】（アタック時・ブロック時） ===")
{
    const s = game("gale-fuuin-attack")
    const gale = put(s, "p1", GALE, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: gale.instanceId }
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: gale.instanceId }) === null, "ゲイルでアタック")
    assert(soulZone(s, "p1") === "life", "アタック時【封印】でソウルコアがライフへ移る")
    assert(gale.cores === 1, "ゲイル上のコアが1減る")

    const s2 = game("gale-fuuin-block")
    const gale2 = put(s2, "p1", GALE, 2)
    const oppAtk = put(s2, "p2", VANILLA, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: gale2.instanceId }
    enterAttackFlash(s2, "p2", oppAtk.instanceId)
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s2, "p1", { type: "block", instanceId: gale2.instanceId }) === null, "ゲイルでブロック")
    assert(soulZone(s2, "p1") === "life", "ブロック時【封印】でソウルコアがライフへ移る")
}

console.log("=== 4. BS39-X03 ③【雷飛翔】成立（回復・動的コア数比較・Lv1低下で一時無効→Lv2復帰で再有効） ===")
{
    const s = game("gale-raihishou-ok")
    seal(s, "p1")
    const gale = put(s, "p1", GALE, 4) // Lv2(3コア以上)・現在4コア
    const allyGod = put(s, "p1", MISTRAL, 1)
    allyGod.isRested = true
    const oppSp4 = put(s, "p2", VANILLA, 4) // 4コア（ゲイル以下→ブロック不可）
    const oppSp5 = put(s, "p2", VANILLA, 5) // 5コア（ゲイルより多い→ブロック可）
    const oppUlt4 = put(s, "p2", ULTI, 4) // アルティメット4コア（ゲイル以下→ブロック不可：Q6288）
    const oppSp2 = put(s, "p2", VANILLA, 2) // 2コア（Lv1低下時の確認用）

    enterAttackFlash(s, "p1", gale.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const err = handleAction(s, "p1", {
        type: "activateAbility",
        instanceId: gale.instanceId,
        effectId: "BS39-X03-e4",
    })
    assert(err === null, `【雷飛翔】起動が通る: ${err ?? ""}`)
    assert(!gale.isRested || !allyGod.isRested, "系統：「神皇」を持つ自分のスピリット1体が回復する（Q6288）")
    assert(unblockableReason(s, "p2", oppSp4, "p1", gale) !== null, "ゲイル(4コア)以下の相手スピリット(4コア)はブロック不可")
    assert(unblockableReason(s, "p2", oppUlt4, "p1", gale) !== null, "ゲイル(4コア)以下の相手アルティメット(4コア)もブロック不可（Q6288）")
    assert(unblockableReason(s, "p2", oppSp5, "p1", gale) === null, "ゲイル(4コア)より多い相手スピリット(5コア)はブロック可")

    // Q6289: 発揮後もゲイルのコア数に追従する（4→3コアに減ると4コアの相手はブロック可になる）
    gale.cores = 3
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppSp4, "p1", gale) === null, "ゲイルが3コアに減ると4コアの相手はブロックできるようになる（Q6289）")
    assert(unblockableReason(s, "p2", oppSp2, "p1", gale) !== null, "3コア以下の相手(2コア)は依然ブロック不可")

    // Q6290: Lv1(2コア)へ下がると一時無効になり、同じフラッシュでLv2(3コア)に戻ると再支払い無しで再有効になる
    gale.cores = 2
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppSp2, "p1", gale) === null, "Lv1に下がるとブロック不可効果が一時無効になる（Q6290）")
    gale.cores = 3
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppSp2, "p1", gale) !== null, "同フラッシュでLv2に戻るとコスト再支払い無しで再有効になる（Q6290）")
}

console.log("=== 5. BS39-X03 ③【雷飛翔】不成立（未封印・Lv1） ===")
{
    const s1 = game("gale-raihishou-unsealed")
    const gale1 = put(s1, "p1", GALE, 3) // Lv2だが未封印
    enterAttackFlash(s1, "p1", gale1.instanceId)
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: gale1.instanceId, effectId: "BS39-X03-e4" }) !== null, "未封印では【雷飛翔】を起動できない")

    const s2 = game("gale-raihishou-lv1")
    seal(s2, "p1")
    const gale2 = put(s2, "p1", GALE, 2) // 封印中だがLv1
    enterAttackFlash(s2, "p1", gale2.instanceId)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: gale2.instanceId, effectId: "BS39-X03-e4" }) !== null, "Lv1では【雷飛翔】を起動できない")
}

console.log("=== 6. SD35-X01 ①【神速封印】成立（フラッシュ・他スピリットのソウルコア可・自1コア消滅封印・【神速】扱いしない） ===")
{
    // 6a: フラッシュでリザーブのみ支払い召喚→自身以外のスピリットのソウルコアをライフへ（Q16827・Q16830）
    // BS19-087 は緑ネクサスなので緑2軽減（5-2=3）だが【神速】コスト0は効かない（Q16829）
    const s = game("mistral-flash-other-soul")
    const ally = put(s, "p1", FALCON, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: ally.instanceId }
    put(s, "p1", SOKU_FREE, 1) // 【神速】コスト0は効かない（Q16829）
    const oppAtk = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [MISTRAL]
    s.players.p1.reserve = 6 // コスト5 - 緑2軽減 = 3、上に置く1 = 計4消費
    enterAttackFlash(s, "p2", oppAtk.instanceId)
    assert(handUsageOptions(s, "p1", 0).some((o) => o.kind === "summon" && (o.usable || o.usableField)), "【神速封印】が handUsageOptions の summon に出る")
    assert(effectiveCost(s, "p1", getCard(MISTRAL)) === 3, "【神速】コスト0の対象外で5-緑2軽減=3（Q16829）")
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" }, handIndex: 0, cores: 1 })
    assert(err === null, `【神速封印】フラッシュ召喚が通る: ${err ?? ""}`)
    assert(s.players.p1.reserve === 2, "リザーブからコスト3＋乗せる1＝4コア消費（0コストにならない）")
    assert(soulZone(s, "p1") === "life", "他スピリットのソウルコアをライフへ置ける（Q16830）")
    assert(ally.cores === 1, "他スピリット上のコアが1減る")
    assert(s.players.p1.life === 6, "ライフが1増える")

    // 6b: 自身にソウルコア1個だけで召喚し、そのソウルコアをライフへ置いて自消滅＋《封印》成立（Q16831）
    const s2 = game("mistral-flash-self-deplete")
    const oppAtk2 = put(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [MISTRAL]
    s2.players.p1.reserve = 6 // コスト5＋ソウルコア1
    s2.players.p1.soulCore = { zone: "reserve" }
    enterAttackFlash(s2, "p2", oppAtk2.instanceId)
    const err2 = handleAction(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" }, handIndex: 0, cores: 1, placeSoulCoreFromReserve: true })
    assert(err2 === null, `ソウルコア1個のみで【神速封印】召喚できる: ${err2 ?? ""}`)
    assert(soulZone(s2, "p1") === "life", "自身のソウルコアをライフへ置いて《封印》できる（Q16831）")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MISTRAL), "コア0になったミストラル・ビットは消滅してトラッシュへ行く")
}

console.log("=== 7. SD35-X01 ①【神速封印】メインステップ（リザーブのみ支払いなら発揮・フィールドから払うと不発揮：Q16828） ===")
{
    // 7a: メインステップでリザーブのみ支払い → ソウルコアをライフへ置ける
    const s1 = game("mistral-main-reserve-only")
    const ally1 = put(s1, "p1", FALCON, 2)
    s1.players.p1.soulCore = { zone: "instance", instanceId: ally1.instanceId }
    s1.players.p1.hand = [MISTRAL]
    s1.players.p1.reserve = 6
    s1.turnPlayer = "p1"
    s1.phase = "main"
    const err1 = handleAction(s1, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" }, handIndex: 0, cores: 1 })
    assert(err1 === null, `メインステップのリザーブのみ召喚が通る: ${err1 ?? ""}`)
    assert(soulZone(s1, "p1") === "life", "メインステップでもリザーブのみ支払いなら【神速封印】が発揮する（Q16828）")

    // 7b: メインステップでフィールドコアを混ぜて支払い → 【神速封印】は発揮しない
    const s2 = game("mistral-main-field-pay")
    const ally2 = put(s2, "p1", FALCON, 3)
    s2.players.p1.soulCore = { zone: "instance", instanceId: ally2.instanceId }
    s2.players.p1.hand = [MISTRAL]
    s2.players.p1.reserve = 6
    s2.turnPlayer = "p1"
    s2.phase = "main"
    const err2 = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        paySources: [{ instanceId: ally2.instanceId, count: 1 }],
        cores: 1,
    })
    assert(err2 === null, `メインステップのフィールドコア込み召喚が通る: ${err2 ?? ""}`)
    assert(soulZone(s2, "p1") === "instance", "フィールドから払ったときは【神速封印】が発揮しない（Q16828）")
}

console.log("=== 8. SD35-X01 ①【神速封印】対話選択（interactiveTargets=true：実行・辞退）とフラッシュ時のフィールド支払い拒否 ===")
{
    // 8a: 対話選択で実行を選ぶ
    const s1 = game("mistral-interactive-yes", true)
    const ally1 = put(s1, "p1", FALCON, 2)
    s1.players.p1.soulCore = { zone: "instance", instanceId: ally1.instanceId }
    const oppAtk1 = put(s1, "p2", VANILLA, 2)
    s1.players.p1.hand = [MISTRAL]
    s1.players.p1.reserve = 6
    enterAttackFlash(s1, "p2", oppAtk1.instanceId)
    assert(handleAction(s1, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" }, handIndex: 0, cores: 1 }) === null, "対話モードで【神速封印】召喚")
    assert(s1.pendingChoice?.kind === "option", `任意の【封印】確認で pendingChoice が止まる（実際: ${s1.pendingChoice?.kind}）`)
    const yesOpt = s1.pendingChoice?.options?.[0] ?? ""
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: yesOpt }) === null, "「【封印】する」を選択")
    assert(soulZone(s1, "p1") === "life", "選択後にソウルコアがライフへ移る")
    assert(s1.pendingChoice === null, "選択後に pendingChoice が解消される")

    // 8b: 対話選択で辞退を選ぶ
    const s2 = game("mistral-interactive-no", true)
    const ally2 = put(s2, "p1", FALCON, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: ally2.instanceId }
    const oppAtk2 = put(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [MISTRAL]
    s2.players.p1.reserve = 6
    enterAttackFlash(s2, "p2", oppAtk2.instanceId)
    assert(handleAction(s2, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" }, handIndex: 0, cores: 1 }) === null, "対話モードで【神速封印】召喚（辞退）")
    assert(s2.pendingChoice?.kind === "option", "辞退ケースでも pendingChoice が止まる")
    const noOpt = s2.pendingChoice?.options?.[1] ?? ""
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: noOpt }) === null, "「【封印】しない」を選択")
    assert(soulZone(s2, "p1") === "instance", "辞退するとソウルコアはスピリット上に残る")
    assert(s2.pendingChoice === null, "辞退後も pendingChoice が解消される")

    // 8c: フラッシュ時にフィールドコアから支払おうとすると拒否される（Q16827）
    const s3 = game("mistral-flash-field-reject")
    const ally3 = put(s3, "p1", FALCON, 3)
    const oppAtk3 = put(s3, "p2", VANILLA, 2)
    s3.players.p1.hand = [MISTRAL]
    s3.players.p1.reserve = 6
    enterAttackFlash(s3, "p2", oppAtk3.instanceId)
    const bad = handleAction(s3, "p1", {
        type: "summon", mode: { kind: "flashSummon", effectId: "SD35-X01-e1" },
        handIndex: 0,
        paySources: [{ instanceId: ally3.instanceId, count: 1 }],
        cores: 1,
    })
    assert(bad !== null, "フラッシュの【神速封印】でフィールドコア支払いは拒否される（Q16827）")
}

console.log("=== 9. SD35-X01 ②【跳躍】成立（封印中Lv2・疲労相手スピリット手札戻し→ライフ-1＋神皇/十冠すべてに+1コア） ===")
{
    const s = game("mistral-choyaku-ok")
    seal(s, "p1")
    const mistral = put(s, "p1", MISTRAL, 2) // Lv2(2コア)・神皇
    const falcon = put(s, "p1", FALCON, 1) // 十冠
    const nonTarget = put(s, "p1", VANILLA, 1) // 神皇・十冠どちらでもない
    const oppRested = put(s, "p2", VANILLA, 2)
    oppRested.isRested = true
    const oppLifeBefore = s.players.p2.life
    const oppResBefore = s.players.p2.reserve
    const oppHandBefore = s.players.p2.hand.length

    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: mistral.instanceId }) === null, "ミストラルでアタック")
    assert(s.players.p2.field.spirits.length === 0, "疲労状態の相手スピリットが手札に戻る（Q16832）")
    assert(s.players.p2.hand.length === oppHandBefore + 1, "相手の手札が1枚増える")
    assert(s.players.p2.life === oppLifeBefore - 1, "相手のライフが1減る")
    assert(s.players.p2.reserve === oppResBefore + 2 + 1, "手札戻しの2コア＋ライフ1個が相手リザーブへ移る")
    assert(mistral.cores === 3, "自身（神皇）にボイドから+1コア")
    assert(falcon.cores === 2, "味方の十冠スピリットにボイドから+1コア")
    assert(nonTarget.cores === 1, "神皇/十冠でない味方にはコアが乗らない")
}

console.log("=== 10. SD35-X01 ②【跳躍】不成立（未封印・相手ライフ減少不可なら戻せない：Q16833・Q16834） ===")
{
    // 10a: 未封印では発揮しない
    const s1 = game("mistral-choyaku-unsealed")
    const mistral1 = put(s1, "p1", MISTRAL, 2)
    const oppRested1 = put(s1, "p2", VANILLA, 1)
    oppRested1.isRested = true
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    assert(handleAction(s1, "p1", { type: "attack", instanceId: mistral1.instanceId }) === null, "未封印でアタック")
    assert(s1.players.p2.field.spirits.length === 1, "未封印では【跳躍】が発揮せず相手スピリットは戻らない")
    assert(s1.players.p2.life === 5, "相手ライフは減らない")

    // 10b: 相手ライフが減らない効果中は手札に戻すこと自体ができない（Q16833・Q16834）
    const s2 = game("mistral-choyaku-life-protected")
    seal(s2, "p1")
    const mistral2 = put(s2, "p1", MISTRAL, 2)
    const oppRested2 = put(s2, "p2", VANILLA, 1)
    oppRested2.isRested = true
    giveTimed(s2, mistral2, { type: "noLifeDamage", includeEffects: true }, "turn", "p2")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: mistral2.instanceId }) === null, "ライフ保護下でアタック")
    assert(s2.players.p2.field.spirits.length === 1, "ライフが減らせないため相手スピリットを手札に戻せない（Q16833）")
    assert(s2.players.p2.life === 5, "相手ライフは減らない")
    assert(mistral2.cores === 2, "ボイドからのコア増加も起きない")
}

console.log("すべてのチェックに合格しました 🎉（part1601）")
