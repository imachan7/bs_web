// smoke パート1810（BS39 u14：《煌臨》・BS39-XX01 起源神皇龍ダイオリジン・BS39-XX02 光導神ゾディアック・ピオーズ）
// docs/design/KOURIN.md §3 の 1〜9 をすべて検証する
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { kourinCheck, kourinWouldDeplete } from "../../shared/rules/kourin"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { bravesOf } from "../../shared/rules"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { attachBrave } from "../../server/src/logic/brave"

const XX01 = "BS39-XX01" // 起源神皇龍ダイオリジン（《煌臨：十冠＆コスト5以上》）
const XX02 = "BS39-XX02" // 光導神ゾディアック・ピオーズ（《煌臨：光導＆コスト5以上》）
const JUKKAN5 = "BS39-RV003" // 獅龍皇子レオグルス（十冠・星魂・皇獣・コスト5）
const JUKKAN4 = "BS39-020" // 乙騎士ルースターナイト（十冠・コスト4）
const KODO6 = "BS39-RVX03" // 光導・神皇・遊精・コスト6（常時効果あり）
const BRAVE_STAR = "BS12-049" // アンフィスバエナー（合体条件：神星/光導/星魂、BP+4000）
const BRAVE_COST4 = "BS30-059" // コスト4以上のスピリット/アルティメット（BP+2000）
const ULT = "BS39-XX03" // 邪神皇デスピアズ（アルティメット）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1）
const BURST_SUMMON = "BS15-082" // 相手の召喚時発揮後バースト
const BURST_LIFE = "BS15-004" // 自分のライフ減少後バースト

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(XX01).name === "起源神皇龍ダイオリジン", "XX01")
    assert(getCard(XX02).name === "光導神ゾディアック・ピオーズ", "XX02")
    assert(getCard(JUKKAN5).family.includes("十冠") && getCard(JUKKAN5).cost === 5, "JUKKAN5 は十冠コスト5")
    assert(getCard(JUKKAN4).family.includes("十冠") && getCard(JUKKAN4).cost === 4, "JUKKAN4 は十冠コスト4")
    assert(getCard(KODO6).family.includes("光導") && getCard(KODO6).cost === 6, "KODO6 は光導コスト6")
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 6
    s.players.p2.reserve = 6
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: attackerId }) === null, "アタック宣言が通る")
    assert(s.battle !== null && s.isFlashTiming, "アタックのフラッシュタイミングに入る")
    // 優先権は防御側にあるので、攻撃側が煌臨する場面では防御側がパスして攻撃側へ渡すこともできる
}

console.log("=== 1. アタック中のスピリットに煌臨：コア・アタック・ブレイヴ・BP の引き継ぎ＋煌臨時 ===")
{
    const s = game("kourin-1")
    const atk = put(s, "p1", JUKKAN5, 3)
    const brave = createInstance(BRAVE_COST4, s.turn, 0)
    attachBrave(s, "p1", atk, brave)
    const oppUlt = put(s, "p2", ULT, 1) // Lv3（Lv4の耐性なし）
    s.players.p1.hand = [XX01]
    startAttackFlash(s, "p1", atk.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュをパス")
    assert(s.priorityPlayer === "p1", "p1にフラッシュ優先権")

    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId })
    assert(err === null, `煌臨が成功する: ${err}`)
    assert(atk.cardId === XX01, "同じ個体の cardId が XX01 に差し替わる")
    assert(atk.kourinOrigins?.join(",") === JUKKAN5, "煌臨元カードが記録される")
    assert(atk.cores === 3, "コア数が引き継がれる")
    assert(atk.isRested === true, "疲労状態が引き継がれる")
    assert(s.battle?.attackerInstanceId === atk.instanceId, "アタック中のまま")
    const atkBraves = bravesOf(s.players.p1, atk)
    assert(atkBraves.length === 1 && atkBraves[0]?.cardId === BRAVE_COST4, "合体条件を満たすブレイヴは残る")
    // XX01 Lv2 BP20000 + BRAVE_COST4 BP2000 = 22000
    assert(effectiveBp(s, "p1", atk) === 22000, `バトルのBPが煌臨先＋ブレイヴになる: ${effectiveBp(s, "p1", atk)}`)
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]がトラッシュへ移動")
    // XX01 煌臨時：相手のアルティメット1体を破壊することで、相手のライフ1個をリザーブへ
    assert(s.players.p2.field.ultimates.length === 0, "煌臨時で相手のアルティメットが破壊された")
    assert(s.players.p2.life === 4, `煌臨時で相手のライフが4に減る: ${s.players.p2.life}`)
    // 公開情報：相手視点の view でも kourinOrigins が見える（Q1068）
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    const seen = oppView.players.p1.field.spirits.find((x) => x.instanceId === atk.instanceId)
    assert(seen?.kourinOrigins?.join(",") === JUKKAN5, "相手視点でも煌臨元が見える")
    void oppUlt
}

console.log("=== 2. 合体条件を満たさなくなったブレイヴだけが分離する ===")
{
    const s = game("kourin-2")
    const sp = put(s, "p1", JUKKAN5, 3)
    const stayBrave = createInstance(BRAVE_COST4, s.turn, 0)
    const dropBrave = createInstance(BRAVE_STAR, s.turn, 0) // 星魂のみ→XX01には合体不可
    attachBrave(s, "p1", sp, stayBrave)
    attachBrave(s, "p1", sp, dropBrave)
    const oppAtk = put(s, "p2", RED, 2)
    s.players.p1.hand = [XX01]
    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(s.priorityPlayer === "p1", "防御側p1がフラッシュ優先権")

    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId })
    assert(err === null, `煌臨が成功する: ${err}`)
    const leftBraves = bravesOf(s.players.p1, sp)
    assert(leftBraves.length === 1 && leftBraves[0]?.cardId === BRAVE_COST4, "条件を満たすブレイヴだけ残る")
    // 分離した BRAVE_STAR は場（コア不足ならトラッシュ、あるいはリザーブから残せるならスピリット状態）へ
    const separatedInTrash = s.players.p1.trashCards.includes(BRAVE_STAR)
    const separatedOnField = s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_STAR)
    assert(separatedInTrash || separatedOnField, "条件を満たさないブレイヴは分離される")
}

console.log("=== 3. [ソウルコア]の場所（ライフ・リザーブ・場から可／トラッシュは不可）＋ライフ減少バースト（Q1048） ===")
{
    // 3a. ライフから支払い → ライフが減り、自分のライフ減少後バーストが発動できる（Q1048）
    const s = game("kourin-3-life")
    s.interactiveTargets = true
    const sp = put(s, "p1", JUKKAN5, 3)
    const oppAtk = put(s, "p2", RED, 1)
    Object.assign(s.players.p1, { soulCore: { zone: "life" } })
    s.players.p1.burst = BURST_LIFE
    s.players.p1.burstSet = true
    s.players.p1.hand = [XX01]
    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId }) === null, "ライフのソウルコアで煌臨できる")
    assert(s.players.p1.life === 4, "ライフが1減る")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "ライフ減少後バーストの発動確認が立つ（Q1048）")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "バーストを閉じる")

    // 3b. 場のスピリットの上から支払い
    const s2 = game("kourin-3-field")
    const sp2 = put(s2, "p1", JUKKAN5, 3)
    const oppAtk2 = put(s2, "p2", RED, 2)
    Object.assign(s2.players.p1, { soulCore: { zone: "instance", instanceId: sp2.instanceId } })
    s2.players.p1.hand = [XX01]
    startAttackFlash(s2, "p2", oppAtk2.instanceId)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp2.instanceId }) === null, "場のソウルコアで煌臨できる")
    assert(sp2.cores === 2, "場のスピリットからソウルコア1個が減る")
    assert(s2.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ")

    // 3c. トラッシュにあれば使えない
    const s3 = game("kourin-3-trash")
    const sp3 = put(s3, "p1", JUKKAN5, 3)
    const oppAtk3 = put(s3, "p2", RED, 2)
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.hand = [XX01]
    startAttackFlash(s3, "p2", oppAtk3.instanceId)
    const chk = kourinCheck(s3, "p1", 0)
    assert(typeof chk === "string", "トラッシュにあるソウルコアでは煌臨できない")
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp3.instanceId }) !== null, "サーバーも拒否する")
}

console.log("=== 4. 「このターンの間 BP+」を引き継ぎ、煌臨元の常時効果は失う（Q1038・Q1039） ===")
{
    const s = game("kourin-4")
    const sp = put(s, "p1", KODO6, 3) // 光導コスト6・常時効果（遊精/爪鳥/異魔神以外は疲労召喚）
    const oppAtk = put(s, "p2", RED, 2)
    s.players.p1.hand = [XX02]
    // このターンの間 BP+3000 を付与
    resolveAction(s, "p1", sp, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "bp", amount: 3000 }] })
    assert(effectiveBp(s, "p1", sp) === 15000, `煌臨前は Lv2(12000)+3000=15000: ${effectiveBp(s, "p1", sp)}`)

    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId }) === null, "XX02で煌臨")
    // XX02 Lv2 BP16000 + 3000 = 19000
    assert(effectiveBp(s, "p1", sp) === 19000, `煌臨後も BP+3000 を引き継ぐ: ${effectiveBp(s, "p1", sp)}`)
    // KODO6 の常時効果（疲労召喚）が消えていることを確認：通常召喚した赤スピリットが回復状態で出る
    s.battle = null
    s.isFlashTiming = false
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [RED]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "赤スピリットを召喚")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === RED)
    assert(summoned !== undefined && !summoned.isRested, "煌臨元 KODO6 の常時効果（疲労召喚）は失われている")
}

console.log("=== 5. 破壊・手札・デッキの下：煌臨元カードも同じ場所へ行く。デッキは順番を選ぶ ===")
{
    // 5a. 破壊 → 本体も煌臨元もトラッシュへ
    const s1 = game("kourin-5-destroy")
    const sp1 = put(s1, "p1", XX01, 3)
    sp1.kourinOrigins = [JUKKAN5]
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 })
    assert(s1.players.p1.field.spirits.length === 0, "場から離れる")
    assert(s1.players.p1.trashCards.includes(XX01) && s1.players.p1.trashCards.includes(JUKKAN5), "本体も煌臨元もトラッシュへ")

    // 5b. 手札バウンス → 本体も煌臨元も手札へ
    const s2 = game("kourin-5-hand")
    const sp2 = put(s2, "p1", XX01, 3)
    sp2.kourinOrigins = [JUKKAN5]
    resolveAction(s2, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s2.players.p1.hand.includes(XX01) && s2.players.p1.hand.includes(JUKKAN5), "本体も煌臨元も手札へ")

    // 5c. デッキの下 → orderPick で順番を選んで戻す
    const s3 = game("kourin-5-deck")
    s3.interactiveTargets = true
    const sp3 = put(s3, "p1", XX01, 3)
    sp3.kourinOrigins = [JUKKAN5]
    s3.players.p1.deck = [RED]
    resolveAction(s3, "p2", null, { type: "return", to: "deckBottom", count: 1 })
    assert(s3.pendingChoice?.orderPick !== undefined, "デッキ下戻しで順番選択（orderPick）が立つ")
    assert(s3.pendingChoice?.pid === "p2", "効果の解決側（p2）が順番を選ぶ（Q1040）")
    assert(s3.pendingChoice?.orderPick?.cardIds.join(",") === `${XX01},${JUKKAN5}`, "本体と煌臨元が順番選択に並ぶ")
    // 逆順（1, 0）で戻す → JUKKAN5 が先、XX01 が一番下
    assert(handleAction(s3, "p2", { type: "resolveChoice", order: ["1", "0"] }) === null, "順番を1回で送る")
    assert(s3.players.p1.deck.join(",") === `${RED},${JUKKAN5},${XX01}`, `選んだ順番でデッキの下に入る: ${s3.players.p1.deck.join(",")}`)
}

console.log("=== 6. 煌臨元カードの破棄で起動／最後の1枚を破棄すると【煌臨中】が消える ===")
{
    const s = game("kourin-6")
    const sp = put(s, "p1", XX02, 3) // Lv2
    sp.kourinOrigins = [KODO6]
    const oppSp = put(s, "p2", RED, 2)
    // 【煌臨中】Lv2：相手の効果を受けない
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "煌臨中は相手の効果で破壊されない")

    // アタック時効果：煌臨元1枚を破棄して回復＆ブロックされない
    startAttackFlash(s, "p1", sp.instanceId)
    assert((sp.kourinOrigins?.length ?? 0) === 0, "煌臨元カードが破棄された")
    assert(s.players.p1.trashCards.includes(KODO6), "破棄した煌臨元がトラッシュへ")
    assert(sp.isRested === false, "アタック時効果で回復した")
    // 最後の1枚を破棄したので【煌臨中】ではなくなり、相手の効果を受けるようになる
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "煌臨元が0枚になると【煌臨中】の耐性が消える")

    // 6b. XX01 の Lv2・Lv3 フラッシュ起動（煌臨元2枚から選んで1枚破棄→相手スピリット1体破壊）
    const s6b = game("kourin-6b")
    s6b.interactiveTargets = true
    const dio = put(s6b, "p1", XX01, 3) // Lv2
    dio.kourinOrigins = [JUKKAN5, KODO6]
    const oppAtk6b = put(s6b, "p2", RED, 2)
    startAttackFlash(s6b, "p2", oppAtk6b.instanceId)
    assert(handleAction(s6b, "p1", { type: "activateAbility", instanceId: dio.instanceId, effectId: "BS39-XX01-e3" }) === null, "XX01 フラッシュ起動")
    assert(s6b.pendingChoice?.kind === "option" && (s6b.pendingChoice.options?.length ?? 0) === 2, "煌臨元2枚なら破棄するカードを選ばせる")
    assert(handleAction(s6b, "p1", { type: "resolveChoice", option: s6b.pendingChoice!.options![1]! }) === null, "2枚目の煌臨元を選んで破棄")
    assert(s6b.players.p1.trashCards.includes(KODO6) && dio.kourinOrigins?.join(",") === JUKKAN5, "選んだ煌臨元だけが破棄される")
    if (s6b.pendingChoice?.kind === "target") {
        assert(handleAction(s6b, "p1", { type: "resolveChoice", instanceId: oppAtk6b.instanceId }) === null, "破壊対象を選ぶ")
    }
    assert(s6b.players.p2.field.spirits.length === 0, "相手のスピリットが破壊された")
}

console.log("=== 7. 召喚時に反応する誘発（召喚時バースト）が煌臨で動かない ===")
{
    const s = game("kourin-7")
    s.interactiveTargets = true
    const sp = put(s, "p1", JUKKAN5, 3)
    const oppAtk = put(s, "p2", RED, 2)
    s.players.p2.burst = BURST_SUMMON
    s.players.p2.burstSet = true
    s.players.p1.hand = [XX01]
    startAttackFlash(s, "p2", oppAtk.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId }) === null, "煌臨する")
    assert(s.pendingChoice === null, "相手の召喚時バーストは発動しない")
    assert(s.players.p2.burstSet === true && s.players.p2.burst === BURST_SUMMON, "バーストは伏せたまま")
}

console.log("=== 8. 使えない場面（メインステップ・手元・分身・条件不一致・手札使用不可） ===")
{
    // 8a. メインステップでは使えない
    const s = game("kourin-8")
    s.phase = "main"
    put(s, "p1", JUKKAN5, 3)
    s.players.p1.hand = [XX01]
    assert(typeof kourinCheck(s, "p1", 0) === "string", "メインステップでは煌臨不可")
    const opts = handUsageOptions(s, "p1", 0)
    const kOpt = opts.find((o) => o.kind === "kourin")
    assert(kOpt !== undefined && !kOpt.usable, "handUsageOptions でも usable=false")

    // 8b. 分身・系統不一致・コスト4は候補に入らない
    const s2 = game("kourin-8b")
    const bunshin = put(s2, "p1", JUKKAN5, 3)
    bunshin.bunshinOf = "dummy"
    put(s2, "p1", JUKKAN4, 3) // 十冠だがコスト4
    put(s2, "p1", RED, 3) // 系統・コストともに不一致
    const oppAtk = put(s2, "p2", RED, 2)
    s2.players.p1.hand = [XX01]
    startAttackFlash(s2, "p2", oppAtk.instanceId)
    assert(typeof kourinCheck(s2, "p1", 0) === "string", "分身・コスト4・系統不一致しかいなければ煌臨不可")

    // 8c. 手元からは煌臨できない（手札に無い）
    s2.players.p1.hand = []
    s2.players.p1.tegamoto = [XX01]
    put(s2, "p1", JUKKAN5, 3)
    assert(typeof kourinCheck(s2, "p1", 0) === "string", "手元からは煌臨不可")

    // 8d. 手札を使えない効果を受けている
    const s3 = game("kourin-8d")
    put(s3, "p1", JUKKAN5, 3)
    const oppAtk3 = put(s3, "p2", RED, 2)
    s3.players.p1.hand = [XX01]
    s3.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "cantUseHandCardsForPid" } }],
    })
    startAttackFlash(s3, "p2", oppAtk3.instanceId)
    assert(typeof kourinCheck(s3, "p1", 0) === "string", "手札使用不可のときは煌臨不可")
}

console.log("=== 9. [ソウルコア]1個だけのスピリットに煌臨→消滅・煌臨時不発・AI は選ばない ===")
{
    const s = game("kourin-9")
    const sp = put(s, "p1", JUKKAN5, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
    const oppUlt = put(s, "p2", ULT, 1) // Lv3（Lv4の耐性なし）
    const oppAtk = put(s, "p2", RED, 2)
    s.players.p1.hand = [XX01]
    startAttackFlash(s, "p2", oppAtk.instanceId)

    // AI は維持コアが足りなくなる煌臨を選ばない
    assert(
        kourinWouldDeplete(s, "p1", XX01, sp, { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }) === true,
        "kourinWouldDeplete が true",
    )
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(!aiMoves.some((m) => m.action.type === "kourin"), "AI は自滅する煌臨を候補に出さない")

    // 実際に実行すると消滅し、煌臨時効果は発揮せず、煌臨元も一緒にトラッシュへ
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId }) === null, "実行自体は合法")
    assert(s.players.p1.field.spirits.length === 0, "コア0になって消滅する")
    assert(s.players.p1.trashCards.includes(XX01) && s.players.p1.trashCards.includes(JUKKAN5), "本体も煌臨元もトラッシュへ")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "煌臨時効果は発揮しない（アルティメット生存）")
    assert(s.players.p2.life === 5, "ライフも減らない")
}

console.log("✅ part1810 全項目通過")
