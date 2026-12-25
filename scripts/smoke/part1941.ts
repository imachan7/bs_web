// smoke パート1941（BS43 u13：《煌臨》の残り8枚。BS43-019/033/041/057/090/X01/RVX05/RVX06）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    enableSoulCore,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules"

const C019 = "BS43-019"
const C033 = "BS43-033"
const C041 = "BS43-041"
const C057 = "BS43-057"
const C090 = "BS43-090"
const CX01 = "BS43-X01"
const CRVX05 = "BS43-RVX05"
const CRVX06 = "BS43-RVX06"
const YGG = "SD01-026" // 鉄騎皇イグドラシル（白・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const DEAD5 = "BS36-016" // 戊の四騎龍ホワイトライダー（紫・コスト5・死竜）
const CLAW5 = "BS01-069" // 征空の翼アクィリーズ（緑・コスト5・爪鳥）
const CLAW3 = "BS01-059" // シダフクロウ（緑・コスト3・爪鳥）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・コスト1）
const WHITE5 = "BS01-091" // 機人ラグーナ（白・コスト5）
const GATLING = "BS01-084" // ガトリングスタンド（白・コスト3・武装）
const TENREI4 = "BS29-031" // 天使ミスエル（黄・コスト4・天霊）
const ANCIENT = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・古竜）
const SOKU = "BS02-026" // マッハジー（緑・コスト1・【神速】）
const VURUM = "BS31-004" // ハガネヴルム（赤・コスト3）
const ACCEL = "BS43-018" // 紫骸旅団アルマゲイズ（【アクセル】）
const CHANGE = "SD42-004" // ディケイドクウガ（【チェンジ】）
const MAGIC_AS = "BS43-050" // 天使クリーエル（マジックとしても扱う・フラッシュ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（メイン・マジック）
const ACCEL_FLASH = "BS37-015" // 美麗鬼アラ（フラッシュ【アクセル】1ドロー）
const NEXUS = "P16-19" // 冬は雪山でスキー大会（白・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C019).name === "紫骸の神皇エグゾ・ウロヴォリアス", "019")
    assert(getCard(C033).name === "雷速の神皇ゲイル・フェニックス・V", "033")
    assert(getCard(C041).name === "秩序戦艦バチマン・ド・ゲール", "041")
    assert(getCard(C057).name === "大煌天使ミカファール", "057")
    assert(getCard(C090).name === "クェーサーレイン" && getCard(C090).type === "magic", "090")
    assert(getCard(CX01).name === "創龍神グラン・ジークフリード", "X01")
    assert(getCard(CRVX05).name === "終焉の騎神ラグナ・ロック", "RVX05")
    assert(getCard(CRVX06).name === "翼神機グラン・ウォーデン", "RVX06")
    assert(getCard(YGG).name === "鉄騎皇イグドラシル", "YGG")
    assert(getCard(DEAD5).family.includes("死竜") && getCard(DEAD5).cost === 5, "DEAD5")
    assert(getCard(CLAW5).family.includes("爪鳥") && getCard(CLAW5).colors.includes("green") && getCard(CLAW5).cost === 5, "CLAW5")
    assert(getCard(CLAW3).family.includes("爪鳥") && getCard(CLAW3).cost === 3, "CLAW3")
    assert(getCard(WHITE5).colors.includes("white") && getCard(WHITE5).cost === 5, "WHITE5")
    assert(getCard(GATLING).family.includes("武装"), "GATLING")
    assert(getCard(TENREI4).family.includes("天霊") && getCard(TENREI4).cost === 4, "TENREI4")
    assert(getCard(ANCIENT).family.includes("古竜") && getCard(ANCIENT).name.includes("ジークフリード"), "ANCIENT")
    assert(getCard(VURUM).name.includes("ヴルム"), "VURUM")
    assert(getCard(NEXUS).type === "nexus", "NEXUS")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[], rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    inst.isRested = rested
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attack(s: GameState, pid: PlayerId, id: string) {
    const err = handleAction(s, pid, { type: "attack", instanceId: id })
    assert(err === null, `アタック宣言（${err ?? "ok"}）`)
}

console.log("=== 1. BS43-019 ===")
{
    // e1: 死竜コスト5以上へ通常《煌臨》
    const s = game("019-e1")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", DEAD5, 1)
    s.players.p1.hand = [C019]
    attack(s, "p1", host.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "019 e1煌臨")
    assert(host.cardId === C019 && host.kourinOrigins?.includes(DEAD5) === true, "019が重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ")
}
{
    // e2: 【アクセル】発揮後に手札から重ねられる（対話で重ね先を選ぶ）
    const s = game("019-e2", true)
    enableSoulCore(s, { zone: "reserve" })
    const atk = put(s, "p1", VANILLA, 1)
    const host1 = put(s, "p1", DEAD5, 1)
    const host2 = put(s, "p1", DEAD5, 1)
    put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [ACCEL, C019]
    attack(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-018-e2" }) === null, "アクセル使用")
    assert(s.pendingChoice !== null, "019の重ね先選択待ち")
    const opt = s.pendingChoice!.options?.find((o) => o.startsWith("2."))
    assert(opt !== undefined, `2体目の選択肢がある: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt! }) === null, "2体目を選ぶ")
    assert(host2.cardId === C019 && host1.cardId === DEAD5, "選んだ2体目に重なった")
    assert(s.players.p1.soulCore?.zone === "trash", "e2でもソウルコアは印刷どおりトラッシュへ")
}
{
    // e2不発: 【チェンジ】の後では出ない
    const s = game("019-e2-change")
    enableSoulCore(s, { zone: "reserve" })
    const atk = put(s, "p1", VANILLA, 1)
    const host = put(s, "p1", DEAD5, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CHANGE, C019]
    attack(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD42-004-e1" })
    assert(host.cardId === DEAD5 && s.players.p1.hand.includes(C019), "チェンジ後019は出ない")
}
{
    // e3: 相手ターン各ステップ開始時、コア1個で消滅→煌臨中ならライフ1個トラッシュ
    const s = game("019-e3")
    s.turnPlayer = "p2"
    put(s, "p1", C019, 2, [DEAD5]) // Lv2・煌臨中
    put(s, "p2", VANILLA, 1)
    s.players.p2.reserve = 0
    fireStepTriggers(s, "core", undefined, "enter", "before")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが消滅した")
    assert(s.players.p2.life === 4, "相手ライフが1減った")

    // 煌臨中でなければライフは減らない
    const s2 = game("019-e3-nokourin")
    s2.turnPlayer = "p2"
    put(s2, "p1", C019, 2)
    put(s2, "p2", VANILLA, 1)
    s2.players.p2.reserve = 0
    fireStepTriggers(s2, "core", undefined, "enter", "before")
    assert(s2.players.p2.field.spirits.length === 0, "消滅はする")
    assert(s2.players.p2.life === 5, "煌臨中でなければライフは減らない")

    // Lv1では発火しない
    const s3 = game("019-e3-lv1")
    s3.turnPlayer = "p2"
    put(s3, "p1", C019, 1, [DEAD5])
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p2.reserve = 0
    fireStepTriggers(s3, "core", undefined, "enter", "before")
    assert(opp3.cores === 1 && s3.players.p2.life === 5, "Lv1では019 e3は発火しない")
}

console.log("=== 2. BS43-033 ===")
{
    // e1: 緑コスト5以上へ通常《煌臨》
    const s = game("033-e1")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", CLAW5, 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C033]
    attack(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "033 e1煌臨")
    assert(host.cardId === C033, "033が重なった")
}
{
    // e2: 爪鳥がアタックしたとき、そのスピリットに重ねられる
    const s = game("033-e2")
    enableSoulCore(s, { zone: "reserve" })
    const atk = put(s, "p1", CLAW5, 1)
    const other = put(s, "p1", CLAW5, 1)
    s.players.p1.hand = [C033]
    attack(s, "p1", atk.instanceId)
    assert(atk.cardId === C033 && other.cardId === CLAW5, "アタックした爪鳥にだけ重なった")

    // 爪鳥でも緑コスト5以上でなければ出ない（別の合格個体がいても）
    const s2 = game("033-e2-ng")
    enableSoulCore(s2, { zone: "reserve" })
    const atk2 = put(s2, "p1", CLAW3, 1)
    put(s2, "p1", CLAW5, 1)
    s2.players.p1.hand = [C033]
    attack(s2, "p1", atk2.instanceId)
    assert(atk2.cardId === CLAW3 && s2.players.p1.hand.includes(C033), "コスト3爪鳥のアタックでは033は出ない")
}
{
    // e3: Lv2アタック時、2コストで回復＋相手1体疲労
    const s = game("033-e3")
    const me = put(s, "p1", C033, 3, [CLAW5]) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-033-e3" }) === null, "033 e3起動")
    assert(!me.isRested, "033が回復した")
    assert(opp.isRested, "相手スピリットが疲労した")
    assert(s.players.p1.reserve === reserveBefore - 2, "2コスト支払った")

    // Lv1では起動できない
    const s2 = game("033-e3-lv1")
    const me2 = put(s2, "p1", C033, 1, [CLAW5])
    put(s2, "p2", VANILLA, 1)
    attack(s2, "p1", me2.instanceId)
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS43-033-e3" }) !== null, "Lv1では033 e3起動不可")

    // e3不発（Q6926）: 1回使って回復した後はもう使えない（ボタンも出ない）
    const s3 = game("033-e3-twice")
    const me3 = put(s3, "p1", C033, 3, [CLAW5])
    const opp3a = put(s3, "p2", VANILLA, 1)
    const opp3b = put(s3, "p2", VANILLA, 1)
    attack(s3, "p1", me3.instanceId)
    handleAction(s3, "p2", { type: "pass" })
    assert(activatableAbilities(s3, "p1", me3).some((a) => a.effectId === "BS43-033-e3"), "疲労状態では033 e3ボタンが出る")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BS43-033-e3" }) === null, "033 e3 1回目")
    assert(!me3.isRested && (opp3a.isRested !== opp3b.isRested), "回復して相手1体だけ疲労")
    handleAction(s3, "p2", { type: "pass" }) // 優先権を戻す（優先権ではなく回復状態で落ちることを見る）
    const reserve3 = s3.players.p1.reserve
    assert(!activatableAbilities(s3, "p1", me3).some((a) => a.effectId === "BS43-033-e3"), "回復後は033 e3ボタンが出ない")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BS43-033-e3" }) !== null, "回復後は033 e3起動不可")
    assert(s3.players.p1.reserve === reserve3, "起動不可ではコストを払わない")

    // e3不発（Q6926）: 「効果で回復できない」間は使えない
    const s4 = game("033-e3-cantrefresh")
    const me4 = put(s4, "p1", C033, 3, [CLAW5])
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.timedEffects.push({
        content: [{ type: "cantRefresh" }],
        target: { kind: "instance", instanceId: me4.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    attack(s4, "p1", me4.instanceId)
    handleAction(s4, "p2", { type: "pass" })
    assert(!activatableAbilities(s4, "p1", me4).some((a) => a.effectId === "BS43-033-e3"), "回復できない間は033 e3ボタンが出ない")
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: me4.instanceId, effectId: "BS43-033-e3" }) !== null, "回復できない間は033 e3起動不可")
    assert(me4.isRested && !opp4.isRested, "回復も相手疲労も起きない")
}

console.log("=== 3. BS43-041 ===")
{
    // e1+e2: 白へ煌臨し、煌臨時に武装スピリットをオープンして無償召喚
    const s = game("041-e1e2")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", WHITE1, 1)
    s.players.p1.deck = [GATLING, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = [C041]
    attack(s, "p1", host.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "041 e1煌臨")
    assert(host.cardId === C041, "041が重なった")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GATLING), "煌臨時に武装が無償召喚された")
}
{
    // e3: アタック時に武装を召喚／武装でなければ破棄
    const s = game("041-e3")
    const me = put(s, "p1", C041, 1, [WHITE1])
    s.players.p1.deck = [GATLING, ...Array.from({ length: 39 }, () => VANILLA)]
    attack(s, "p1", me.instanceId)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GATLING), "アタック時に武装が無償召喚された")

    const s2 = game("041-e3-ng")
    const me2 = put(s2, "p1", C041, 1, [WHITE1])
    attack(s2, "p1", me2.instanceId)
    assert(s2.players.p1.trashCards.includes(VANILLA), "武装でないオープンは破棄")
    assert(s2.players.p1.field.spirits.length === 1, "召喚されていない")
}
{
    // e4: 相手の効果で離れるとき煌臨元ネクサスを配置／自分の効果では出ない
    const s = game("041-e4")
    const me = put(s, "p1", C041, 2, [NEXUS, WHITE1]) // Lv2
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS), "煌臨元ネクサスが配置された")

    const s2 = game("041-e4-own")
    const me2 = put(s2, "p1", C041, 2, [NEXUS, WHITE1])
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s2.players.p1.field.nexuses.length === 0, "自分の効果で離れるときは配置しない")

    // 煌臨元にネクサスが無ければ聞かれない（対話）
    const s3 = game("041-e4-none", true)
    const me3 = put(s3, "p1", C041, 2, [WHITE1])
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s3.pendingChoice === null, "ネクサスが無ければ確認も出ない")

    // e4対話: 配置するネクサスを選んだ後、置くコアを選べて、選んだ後に離れる処理の続きが抜けない
    const s4 = game("041-e4-cores", true)
    const me4 = put(s4, "p1", C041, 2, [NEXUS, WHITE1]) // Lv2
    const reserve4 = s4.players.p1.reserve
    destroySpirit(s4, "p1", me4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s4.pendingChoice !== null, "041 e4配置確認待ち")
    const deployOpt = s4.pendingChoice!.options?.find((o) => o.includes("配置する"))
    assert(deployOpt !== undefined, `配置選択肢: ${JSON.stringify(s4.pendingChoice?.options)}`)
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: deployOpt! }) === null, "ネクサスを配置する")
    assert(s4.pendingChoice !== null && s4.pendingChoice.options?.some((o) => o.startsWith("コア2個")) === true, `置くコアの選択待ち: ${JSON.stringify(s4.pendingChoice?.options)}`)
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: s4.pendingChoice!.options!.find((o) => o.startsWith("コア2個"))! }) === null, "コア2個を選ぶ")
    const placed4 = s4.players.p1.field.nexuses.find((n) => n.cardId === NEXUS)
    assert(placed4 !== undefined && placed4.cores === 2, "選んだコア2個でネクサスが配置された")
    assert(s4.players.p1.reserve === reserve4 - 2 + 2, "置いたコア2個はリザーブから引かれ、離れたホストのコア2個がリザーブへ戻る")
    assert(!s4.players.p1.field.spirits.some((sp) => sp.instanceId === me4.instanceId), "選択の後もスピリットは場を離れる")
    assert(s4.pendingChoice === null, "選択が解消して離れる処理が終わる")
}

console.log("=== 4. BS43-057 ===")
{
    // e1+e2: 天霊コスト4以上へ煌臨し、手札/トラッシュのマジック扱いを煌臨元へ
    const s = game("057-e1e2")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", TENREI4, 3)
    s.players.p1.trashCards = [MAGIC_AS, VANILLA]
    s.players.p1.hand = [C057, DOUBLE_DRAW]
    attack(s, "p1", host.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "057 e1煌臨")
    assert(host.cardId === C057, "057が重なった")
    assert(host.kourinOrigins?.includes(MAGIC_AS) === true, "トラッシュのマジック扱いスピリットが煌臨元へ")
    assert(host.kourinOrigins?.includes(DOUBLE_DRAW) === true, "手札のマジックが煌臨元へ")
    assert(host.kourinOrigins?.includes(VANILLA) !== true, "通常スピリットは煌臨元へ入れられない")
}
{
    // e3対話: 煌臨元マジック扱いを破棄してフラッシュ発揮→対象選択→召喚選択→再開
    const s = game("057-e3", true)
    const me = put(s, "p1", C057, 3, [TENREI4, MAGIC_AS]) // Lv2
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    attack(s, "p1", me.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-057-e3" }) === null, "057 e3起動")
    assert(s.pendingChoice !== null, "破棄する煌臨元の選択待ち")
    const opt = s.pendingChoice!.options?.find((o) => o.includes(getCard(MAGIC_AS).name))
    assert(opt !== undefined, `マジック扱いの選択肢: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt! }) === null, "マジック扱いを選ぶ")
    // フラッシュ効果の対象選択
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "フラッシュ対象を選ぶ")
    }
    // 召喚するか選択
    assert(s.pendingChoice !== null, "発揮後の召喚確認待ち")
    const summonOpt = s.pendingChoice!.options?.find((o) => o.includes("召喚する"))
    assert(summonOpt !== undefined, `召喚選択肢: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt! }) === null, "召喚する")
    if (s.pendingChoice?.options?.[0]?.startsWith("コア")) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "置くコア数を選ぶ")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAGIC_AS), "発揮後にスピリットとして召喚された")
    assert(s.pendingChoice === null, `選択が解消して再開した pending=${JSON.stringify(s.pendingChoice)} field=${s.players.p1.field.spirits.map((sp) => sp.cardId)} trash=${s.players.p1.trashCards}`)
}
{
    // e3不発: 煌臨元に通常スピリットだけでは起動できない（ボタンも出ない）
    const s = game("057-e3-ng")
    const me = put(s, "p1", C057, 3, [TENREI4, VANILLA])
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", me.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(!activatableAbilities(s, "p1", me).some((a) => a.effectId === "BS43-057-e3"), "破棄できるカードが無ければ057 e3ボタンが出ない")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-057-e3" }) !== null, "破棄できるカードが無ければ057 e3起動不可")
    assert(me.kourinOrigins?.includes(VANILLA) === true, "通常スピリットは破棄されない")
    assert(s.players.p1.field.spirits.length === 1, "召喚もされない")

    // e3候補: 対象が要るのに相手スピリットがいないマジックは候補に出さない
    const s2 = game("057-e3-target-missing", true)
    const me2 = put(s2, "p1", C057, 3, [TENREI4, MAGIC_AS, DOUBLE_DRAW]) // Lv2
    attack(s2, "p1", me2.instanceId)
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS43-057-e3" }) === null, "解決できるマジックがあれば057 e3起動")
    assert(s2.pendingChoice !== null, "破棄する煌臨元の選択待ち")
    assert(!s2.pendingChoice!.options?.some((o) => o.includes(getCard(MAGIC_AS).name)), `対象不在のマジックは候補に出ない: ${JSON.stringify(s2.pendingChoice?.options)}`)
    assert(s2.pendingChoice!.options?.some((o) => o.includes(getCard(DOUBLE_DRAW).name)) === true, "解決できるマジックは候補に出る")

    // e3不発: 対象不在のマジックしか無ければサーバーも断る
    const s3 = game("057-e3-only-target-missing")
    const me3 = put(s3, "p1", C057, 3, [TENREI4, MAGIC_AS]) // Lv2
    attack(s3, "p1", me3.instanceId)
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BS43-057-e3" }) !== null, "対象不在のマジックしか無ければ057 e3起動不可")
    assert(me3.kourinOrigins?.includes(MAGIC_AS) === true, "対象不在のマジックは破棄されない")
}

console.log("=== 5. BS43-090 ===")
{
    // e2: フラッシュでBP10000以下を破壊／ヴルムがいればBP20000以下
    const s = game("090-e2")
    const atk = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C090]
    attack(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "090使用")
    assert(!s.players.p2.field.spirits.includes(opp), "BP10000以下が破壊された")

    const s2 = game("090-e2-vurum")
    put(s2, "p1", VURUM, 1)
    const atk2 = put(s2, "p1", VANILLA, 1)
    const big = put(s2, "p2", C033, 3) // BP15000
    s2.players.p1.hand = [C090]
    attack(s2, "p1", atk2.instanceId)
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p2.field.spirits.includes(big), "ヴルムがいればBP15000も破壊")

    const s3 = game("090-e2-big-ng")
    const atk3 = put(s3, "p1", VANILLA, 1)
    const big3 = put(s3, "p2", C033, 3)
    s3.players.p1.hand = [C090]
    attack(s3, "p1", atk3.instanceId)
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.players.p2.field.spirits.includes(big3), "ヴルムなしではBP15000は破壊されない")
}
{
    // e1: 相手の効果でスピリットが召喚されたとき無償使用／通常召喚では使えない
    const s = game("090-e1")
    const src = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C090]
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", src, { type: "summon", from: "hand" })
    assert(s.players.p1.trashCards.includes(C090), "相手効果召喚で090を無償使用した")
    assert(s.players.p2.field.spirits.length === 1, "相手スピリット1体が破壊された")

    const s2 = game("090-e1-normal")
    s2.phase = "main"
    s2.turnPlayer = "p2"
    s2.players.p1.hand = [C090]
    s2.players.p2.hand = [VANILLA]
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手通常召喚")
    assert(s2.players.p1.hand.includes(C090), "通常召喚では090は使えない")

    // 【神速】も「効果で召喚」に入る（Q270）
    const s3 = game("090-e1-soku")
    const mine = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [C090]
    s3.players.p2.hand = [SOKU]
    s3.players.p2.reserve = 9
    attack(s3, "p1", mine.instanceId)
    assert(handleAction(s3, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "相手が【神速】で召喚")
    assert(s3.players.p1.trashCards.includes(C090), "相手の【神速】での召喚でも090を無償使用できる")
}

console.log("=== 6. BS43-X01 ===")
{
    // e1: 自分のターン、煌臨中スピリットへ重ねられる（メインでも）
    const s = game("x01-e1")
    enableSoulCore(s, { zone: "reserve" })
    s.phase = "main"
    const host = put(s, "p1", C041, 2, [WHITE1])
    s.players.p1.hand = [CX01]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "X01 e1メインで煌臨")
    assert(host.cardId === CX01, "X01が重なった")

    // 煌臨中でないスピリットには重ねられない
    const s2 = game("x01-e1-ng")
    enableSoulCore(s2, { zone: "reserve" })
    s2.phase = "main"
    const host2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [CX01]
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "非煌臨中にはX01を重ねられない")
}
{
    // e2: 自分アタックステップ、相手アクセルを手札古竜追加で無効／古竜なしでは聞かれない
    const s = game("x01-e2")
    const atk = put(s, "p1", VANILLA, 1)
    const me = put(s, "p1", CX01, 1, [C041]) // Lv1・煌臨中
    s.players.p1.hand = [ANCIENT]
    s.players.p2.hand = [ACCEL_FLASH]
    attack(s, "p1", atk.instanceId)
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" }) === null, "相手アクセル使用")
    assert(s.players.p2.hand.length === 0, "アクセルは無効化されドローしない")
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(ACCEL_FLASH), "無効アクセルはトラッシュへ")
    assert(me.kourinOrigins?.includes(ANCIENT) === true, "手札の古竜が煌臨元に追加された")

    const s2 = game("x01-e2-ng", true)
    const atk2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p1", CX01, 1, [C041])
    s2.players.p2.hand = [ACCEL_FLASH]
    attack(s2, "p1", atk2.instanceId)
    handleAction(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" })
    assert(s2.pendingChoice === null, "古竜が無ければ無効化確認は出ない")
    assert(s2.players.p2.hand.length === 1, "通常通り1ドロー")
}
{
    // e3: アタック時、ジークフリード煌臨元を無償召喚してライフをリザーブへ
    const s = game("x01-e3")
    const me = put(s, "p1", CX01, 2, [ANCIENT]) // Lv2
    attack(s, "p1", me.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const reserveBefore = s.players.p2.reserve
    const e3err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-X01-e3" })
    assert(e3err === null, `X01 e3起動（${e3err ?? "ok"}）pending=${JSON.stringify(s.pendingChoice)}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ANCIENT), "ジークフリードが無償召喚された")
    assert(s.players.p2.life === 4 && s.players.p2.reserve === reserveBefore + 1, "ライフのコアが相手リザーブへ")

    // 煌臨元にジークフリードが無ければライフは削れない
    const s2 = game("x01-e3-ng")
    const me2 = put(s2, "p1", CX01, 2, [VANILLA])
    attack(s2, "p1", me2.instanceId)
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS43-X01-e3" })
    assert(s2.players.p2.life === 5, "ジークフリードなしではライフは減らない")
}

console.log("=== 7. BS43-RVX05 ===")
{
    // e1+e3: 鉄騎皇イグドラシルのアタック時、手札から無償召喚→召喚時ボイドから6コア
    const s = game("rvx05-e1-hand")
    const ygg = put(s, "p1", YGG, 1)
    s.players.p1.hand = [CRVX05]
    attack(s, "p1", ygg.instanceId)
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === CRVX05)
    assert(summoned !== undefined, "手札からRVX05が無償召喚された")
    assert((summoned?.cores ?? 0) >= 7, `召喚時にボイドから6コア置かれた (cores=${summoned?.cores})`)

    // 手元からも召喚できる
    const s2 = game("rvx05-e1-tegamoto")
    const ygg2 = put(s2, "p1", YGG, 1)
    s2.players.p1.tegamoto = [CRVX05]
    attack(s2, "p1", ygg2.instanceId)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CRVX05), "手元からRVX05が無償召喚された")

    // 別のスピリットのアタックでは出ない／トラッシュからは出ない
    const s3 = game("rvx05-e1-ng")
    const other = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [CRVX05]
    attack(s3, "p1", other.instanceId)
    assert(s3.players.p1.hand.includes(CRVX05), "イグドラシル以外のアタックでは出ない")

    const s4 = game("rvx05-e1-trash")
    const ygg4 = put(s4, "p1", YGG, 1)
    s4.players.p1.trashCards = [CRVX05]
    attack(s4, "p1", ygg4.instanceId)
    assert(!s4.players.p1.field.spirits.some((sp) => sp.cardId === CRVX05), "トラッシュからは召喚できない")
}
{
    // e2: 【アクセル】で相手スピリットすべて疲労→手元へ
    const s = game("rvx05-e2")
    const atk = put(s, "p1", VANILLA, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", GATLING, 1)
    s.players.p1.hand = [CRVX05]
    attack(s, "p1", atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-RVX05-e2" }) === null, "RVX05アクセル使用")
    assert(opp1.isRested && opp2.isRested, "相手スピリットすべて疲労")
    assert(s.players.p1.tegamoto.includes(CRVX05), "発揮後手元に置かれた")
}
{
    // e4/e5: Lv2アタック時ターン1回回復（2回目は回復しない）／Lv1では回復しない
    const s = game("rvx05-e4")
    const me = put(s, "p1", CRVX05, 2) // Lv2
    attack(s, "p1", me.instanceId)
    assert(!me.isRested, "アタック時に回復した")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // 同ターン2回目のアタックでは回復しない
    attack(s, "p1", me.instanceId)
    assert(me.isRested, "同ターン2回目は回復しない")

    // ブロック時も回復する（e5）
    const sb = game("rvx05-e5-block")
    sb.turnPlayer = "p2"
    const oppAtk = put(sb, "p2", VANILLA, 1)
    const blocker = put(sb, "p1", CRVX05, 2)
    attack(sb, "p2", oppAtk.instanceId)
    handleAction(sb, "p1", { type: "pass" })
    handleAction(sb, "p2", { type: "pass" })
    assert(handleAction(sb, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "RVX05でブロック")
    assert(!blocker.isRested, "ブロック時に回復した")

    const s2 = game("rvx05-e4-lv1")
    const me2 = put(s2, "p1", CRVX05, 1) // Lv1
    attack(s2, "p1", me2.instanceId)
    assert(me2.isRested, "Lv1では回復しない")
}

console.log("=== 8. BS43-RVX06 ===")
{
    // e1: 白コスト5以上へ通常《煌臨》
    const s = game("rvx06-e1")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", WHITE5, 1)
    s.players.p1.hand = [CRVX06]
    attack(s, "p1", host.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RVX06 e1煌臨")
    assert(host.cardId === CRVX06, "RVX06が重なった")
}
{
    // e2: 相手マジック使用時、ソウルコアを置かずに煌臨して無効（対話で重ね先選択→再開）
    const s = game("rvx06-e2", true)
    enableSoulCore(s, { zone: "reserve" })
    s.turnPlayer = "p2"
    s.phase = "main"
    const host1 = put(s, "p1", WHITE5, 1)
    const host2 = put(s, "p1", WHITE5, 1)
    s.players.p1.hand = [CRVX06]
    s.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手マジック使用")
    assert(s.pendingChoice !== null, "RVX06の重ね先選択待ち")
    const opt = s.pendingChoice!.options?.find((o) => o.startsWith("2."))
    assert(opt !== undefined, `2体目の選択肢: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt! }) === null, "2体目に煌臨して無効")
    assert(host2.cardId === CRVX06 && host1.cardId === WHITE5, "選んだスピリットに重なった")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはトラッシュに置かれていない")
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(DOUBLE_DRAW), "マジックは無効化されトラッシュへ")
    assert(s.pendingChoice === null, "選択後に再開した")

    // 断ったらマジックはそのまま解決する
    const s2 = game("rvx06-e2-decline", true)
    enableSoulCore(s2, { zone: "reserve" })
    s2.turnPlayer = "p2"
    s2.phase = "main"
    put(s2, "p1", WHITE5, 1)
    s2.players.p1.hand = [CRVX06]
    s2.players.p2.hand = [DOUBLE_DRAW]
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.pendingChoice !== null, "無効化確認待ち")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "断る")
    assert(s2.players.p2.hand.length === 2, "断ったら通常通り2ドロー")
    assert(s2.players.p1.hand.includes(CRVX06), "RVX06は手札に残る")
}
{
    // e3: 他の武装が疲労したとき回復／Lv1・武装以外では回復しない
    const s = game("rvx06-e3")
    const me = put(s, "p1", CRVX06, 2, [WHITE5], true) // Lv2・疲労
    const armed = put(s, "p1", GATLING, 1)
    attack(s, "p1", armed.instanceId)
    assert(!me.isRested, "武装の疲労でRVX06が回復した")

    const s2 = game("rvx06-e3-lv1")
    const me2 = put(s2, "p1", CRVX06, 1, [WHITE5], true)
    const armed2 = put(s2, "p1", GATLING, 1)
    attack(s2, "p1", armed2.instanceId)
    assert(me2.isRested, "Lv1では回復しない")

    const s3 = game("rvx06-e3-ng")
    const me3 = put(s3, "p1", CRVX06, 2, [WHITE5], true)
    const other = put(s3, "p1", VANILLA, 1)
    attack(s3, "p1", other.instanceId)
    assert(me3.isRested, "武装以外の疲労では回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1941）")
