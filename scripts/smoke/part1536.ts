// smoke パート1536（BSC20_24 u06：N3 combineOwnBrave.selfBrave／N4 mustAttack.targetSelf／F9 braveExtraCombine.hostName／F11 trashReturnOnNameSummoned.cost）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { braveCombineCandidates } from "../../shared/summon"
import { activatableAbility } from "../../shared/rules"

const HOTARU = "BSC21-006" // 蛍丸（緑・ブレイヴ・コスト4）
const DOUJIKIRI = "BSC21-007" // 風翼刀ドウジキリ（緑・ブレイヴ・コスト5・N3）
const ICHIGO = "BSC21-008" // 一期一振（白・ブレイヴ・コスト4・N4）
const HIMETSURU = "BSC21-009" // 姫鶴一文字（黄・ブレイヴ・コスト4・F9）
const OKURIKARA = "BSC21-011" // 大倶梨伽羅（青・ブレイヴ・コスト4・F11）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const PURPLE2 = "BS01-028" // リブ・リーパー（紫・コスト2）
const LOW3 = "BS01-008" // メタルバーン（赤・コスト3）
const HOST4A = "BS01-012" // トライソードン（赤・コスト4）
const HOST4B = "BS01-013" // タウロスナイト（赤・コスト4）
const SPIRIT8 = "BS01-025" // 要塞龍ギガ（赤・コスト8）
const ULT8 = "BS34-CP07" // 戦国六武将レオンランサー（赤・アルティメット・コスト8）
const ULT7 = "BS24-064" // アルティメット・ケツァルカトル（紫・アルティメット・コスト7）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HOTARU).name === "蛍丸" && getCard(HOTARU).type === "brave", "HOTARUは蛍丸")
    assert(getCard(DOUJIKIRI).name === "風翼刀ドウジキリ" && getCard(DOUJIKIRI).type === "brave", "DOUJIKIRIは風翼刀ドウジキリ")
    assert(getCard(ICHIGO).name === "一期一振" && getCard(ICHIGO).type === "brave", "ICHIGOは一期一振")
    assert(getCard(HIMETSURU).name === "姫鶴一文字" && getCard(HIMETSURU).type === "brave", "HIMETSURUは姫鶴一文字")
    assert(getCard(OKURIKARA).name === "大倶梨伽羅" && getCard(OKURIKARA).type === "brave", "OKURIKARAは大倶梨伽羅")
    assert(getCard(HOST4A).name === "トライソードン" && getCard(HOST4A).cost === 4, "HOST4Aはコスト4")
    assert(getCard(HOST4B).name === "タウロスナイト" && getCard(HOST4B).cost === 4, "HOST4Bはコスト4")
    assert(getCard(LOW3).name === "メタルバーン" && getCard(LOW3).cost === 3, "LOW3はコスト3")
    assert(getCard(SPIRIT8).name === "要塞龍ギガ" && getCard(SPIRIT8).cost === 8, "SPIRIT8はコスト8スピリット")
    assert(getCard(ULT8).name === "戦国六武将レオンランサー" && getCard(ULT8).type === "ultimate" && getCard(ULT8).cost === 8, "ULT8はコスト8アルティメット")
    assert(getCard(ULT7).name === "アルティメット・ケツァルカトル" && getCard(ULT7).type === "ultimate" && getCard(ULT7).cost === 7, "ULT7はコスト7アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const list = getCard(cardId).type === "ultimate" ? s.players[pid].field.ultimates : s.players[pid].field.spirits
    list.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. N3（風翼刀ドウジキリ）：対話ありで他のコスト4以上スピリットへ合体し直し＋疲労引き継ぎ ===")
{
    const s = game("n3-ok", true)
    const host1 = put(s, "p1", HOST4A, 2)
    const host2 = put(s, "p1", HOST4B, 2)
    const host3 = put(s, "p1", HOST4A, 2)
    const brave = combine(s, "p1", host1, DOUJIKIRI)
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    // host1 がアタックして疲労状態になり、フラッシュタイミングに入る
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: host1.instanceId })
    assert(atkErr === null && host1.isRested, "host1がアタックして疲労状態になる")
    // 優先権は防御側（p2）からなので p2 がパスして p1 にフラッシュ優先権を渡す
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュをパス")
    assert(s.priorityPlayer === "p1" && s.isFlashTiming, "p1のフラッシュタイミング")
    assert(activatableAbility(s, "p1", host1)?.effectId === "BSC21-007-e2", "ドウジキリの起動能力が使える")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC21-007-e2" })
    assert(actErr === null, "起動に成功する")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "候補2体なので対話選択待ちになる")
    assert(!s.pendingChoice!.candidates.includes(host1.instanceId), "現在のホスト自身は候補に含まれない")
    assert(s.pendingChoice!.candidates.includes(host2.instanceId) && s.pendingChoice!.candidates.includes(host3.instanceId), "他のコスト4以上2体が候補")
    assert(!host2.isRested, "合体し直し前は host2 は回復状態")
    const pickErr = handleAction(s, "p1", { type: "resolveChoice", instanceId: host2.instanceId })
    assert(pickErr === null, "host2 を選んで再開できる")
    assert((host1.braveRefs ?? []).length === 0, "元のホストから外れている")
    assert((host2.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "host2 に合体し直された")
    assert(host2.isRested === true, "元のホストの疲労状態を引き継いで host2 も疲労する（Q20923）")
    assert(opp.cores === 1, "相手盤面は変わらない")
}

console.log("=== 2. N3（風翼刀ドウジキリ）：動かない場面（コスト3以下のみ／相手AS） ===")
{
    const s = game("n3-ng", false)
    const host1 = put(s, "p1", HOST4A, 2)
    put(s, "p1", LOW3, 2)
    combine(s, "p1", host1, DOUJIKIRI)
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.battle = { attackerInstanceId: host1.instanceId, blockerInstanceId: null, directed: false }
    assert(activatableAbility(s, "p1", host1) === null, "他の合体先がコスト3以下だけなら起動不可")
    // コスト4以上を追加しても、相手のアタックステップでは起動不可
    put(s, "p1", HOST4B, 2)
    s.turnPlayer = "p2"
    assert(activatableAbility(s, "p1", host1) === null, "相手のアタックステップでは起動不可")
}

console.log("=== 3. N4（一期一振）：対話ありで相手スピリット1体指定→最初にこのスピリットへアタック強制 ===")
{
    const s = game("n4-ok", true)
    const host = put(s, "p1", HOST4A, 2)
    combine(s, "p1", host, ICHIGO)
    const oppA = put(s, "p2", HOST4A, 1)
    const oppB = put(s, "p2", HOST4B, 1)
    const oppUlt = put(s, "p2", ULT8, 3)
    s.turnPlayer = "p2"
    s.phase = "main"
    // p2 がアタックステップへ入ると、p1 の一期一振の『相手のアタックステップ開始時』が任意確認で止まる
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2がアタックステップへ進む")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "一期一振の任意発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "発動するを選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "相手スピリット選択待ちになる")
    assert(!s.pendingChoice!.candidates.includes(oppUlt.instanceId), "相手のアルティメットは指定できない")
    assert(s.pendingChoice!.candidates.includes(oppA.instanceId) && s.pendingChoice!.candidates.includes(oppB.instanceId), "相手スピリット2体が候補")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "oppAを指定する")
    assert(s.pendingChoice === null, "指定が完了")
    // 他のスピリット（oppB）は先にアタックできない
    const errOther = handleAction(s, "p2", { type: "attack", instanceId: oppB.instanceId })
    assert(errOther !== null, "指定されていない oppB は先にアタックできない")
    // ターン終了も拒否される
    const errEnd = handleAction(s, "p2", { type: "endTurn" })
    assert(errEnd !== null, "指定された oppA がアタックできる間はターン終了できない")
    // oppA の通常アタック（ライフ狙い）は拒否される
    const errLife = handleAction(s, "p2", { type: "attack", instanceId: oppA.instanceId })
    assert(errLife !== null, "oppA はライフへ通常アタックできない")
    // oppA による host への指定アタックは通り、フラッシュ①を飛ばして host がブロッカーに確定する
    const okDirect = handleAction(s, "p2", { type: "attack", instanceId: oppA.instanceId, targetSpiritInstanceId: host.instanceId })
    assert(okDirect === null && s.battle?.directed === true && s.battle?.blockerInstanceId === host.instanceId, "oppA が最初に host へ指定アタックできる")
}

console.log("=== 4. N4（一期一振）：指定スピリット疲労中・指定先不在なら強制消滅 ===")
{
    // 4a: 指定されたスピリットが疲労状態なら他のスピリットが先にアタックしてよい
    const s1 = game("n4-rested", false)
    const host1 = put(s1, "p1", HOST4A, 2)
    combine(s1, "p1", host1, ICHIGO)
    const oppA1 = put(s1, "p2", HOST4A, 1)
    const oppB1 = put(s1, "p2", HOST4B, 1)
    oppA1.isRested = true
    s1.turnPlayer = "p2"
    s1.phase = "main"
    assert(handleAction(s1, "p2", { type: "nextPhase" }) === null, "アタックステップへ")
    // 非対話では実効BP最大の1体（oppA1 か oppB1）が選ばれるので、oppA1 だけ残して指定させてから疲労させる
    const s2 = game("n4-rested2", false)
    const host2 = put(s2, "p1", HOST4A, 2)
    combine(s2, "p1", host2, ICHIGO)
    const oppA2 = put(s2, "p2", HOST4A, 1)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "oppA2 を指定してアタックステップへ")
    oppA2.isRested = true
    const oppB2 = put(s2, "p2", HOST4B, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppB2.instanceId }) === null, "指定スピリットが疲労中なら他スピリットが先にアタックできる")

    // 4b: 指定先（host）が場を離れたら強制が消える（通常アタック強制に変わらない）
    const s3 = game("n4-gone", false)
    const host3 = put(s3, "p1", HOST4A, 2)
    combine(s3, "p1", host3, ICHIGO)
    const oppA3 = put(s3, "p2", HOST4A, 1)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    assert(handleAction(s3, "p2", { type: "nextPhase" }) === null, "oppA3 を指定してアタックステップへ")
    // host3 が場を離れた状態を作る
    s3.players.p1.field.spirits = s3.players.p1.field.spirits.filter((x) => x.instanceId !== host3.instanceId)
    refreshLevelAsOverrides(s3)
    assert(handleAction(s3, "p2", { type: "endTurn" }) === null, "指定先が場を離れたら強制が消え、ターン終了できる（通常アタック強制にならない）")
    assert(oppA3.isRested === false && oppB1.cores === 1, "oppA3 はアタックを強制されていない")
}

console.log("=== 5. F9（姫鶴一文字）：剣聖姫ツルへの追加合体と、完全一致・合体条件の境界 ===")
{
    const host4Card = getCard(HOST4A)
    const host4bCard = getCard(HOST4B)
    const low3Card = getCard(LOW3)
    const orig4a = host4Card.name
    const orig4b = host4bCard.name
    const orig3 = low3Card.name
    try {
        host4Card.name = "剣聖姫ツル"
        host4bCard.name = "剣聖姫ツルX"
        low3Card.name = "剣聖姫ツル"

        const s = game("f9", false)
        const tsuru = put(s, "p1", HOST4A, 2)
        const tsuruX = put(s, "p1", HOST4B, 2)
        const tsuruLow = put(s, "p1", LOW3, 2)
        combine(s, "p1", tsuru, HOTARU)
        combine(s, "p1", tsuruX, HOTARU)

        const cands = braveCombineCandidates(s, "p1", HIMETSURU)
        assert(cands.includes(tsuru.instanceId), "別ブレイヴ合体中の『剣聖姫ツル』（コスト4以上）に姫鶴一文字を追加合体できる")
        assert(!cands.includes(tsuruX.instanceId), "完全一致しない『剣聖姫ツルX』には追加合体できない（Q20926）")
        assert(!cands.includes(tsuruLow.instanceId), "コスト3以下の『剣聖姫ツル』には合体条件（コスト4以上）で合体できない")

        // 実際に手札から追加合体召喚しても通る
        s.phase = "main"
        s.players.p1.hand.push(HIMETSURU)
        const err = handleAction(s, "p1", {
            type: "summon",
            handIndex: s.players.p1.hand.length - 1,
            braveTargetInstanceId: tsuru.instanceId,
        })
        assert(err === null && (tsuru.braveRefs ?? []).length === 2, "剣聖姫ツルに2つ目のブレイヴとして姫鶴一文字を合体召喚できる")
    } finally {
        host4Card.name = orig4a
        host4bCard.name = orig4b
        low3Card.name = orig3
    }
}

console.log("=== 6. F11（大倶梨伽羅）：コスト8の自分アルティメット召喚でトラッシュから全枚数戻る ===")
{
    // 動く：コスト8の自分アルティメット召喚でトラッシュの2枚すべてが手札に戻る
    const s1 = game("f11-ok", false)
    s1.phase = "main"
    s1.players.p1.life = 3 // ULT8 の召喚条件「自分のライフ3以下」
    s1.players.p1.trashCards.push(OKURIKARA, OKURIKARA)
    s1.players.p1.hand = [ULT8]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(err1 === null, "コスト8アルティメットを召喚できる")
    assert(s1.players.p1.hand.filter((id) => id === OKURIKARA).length === 2, "トラッシュの大倶梨伽羅2枚すべてが手札に戻った")
    assert(!s1.players.p1.trashCards.includes(OKURIKARA), "トラッシュに大倶梨伽羅は残っていない")

    // 動かない：コスト7アルティメット・コスト8スピリット召喚では戻らない
    const s2 = game("f11-ng", false)
    s2.phase = "main"
    s2.players.p1.reserve = 20
    put(s2, "p1", PURPLE2, 1) // ULT7 の召喚条件「自分の紫スピリット1体以上」
    s2.players.p1.trashCards.push(OKURIKARA)
    s2.players.p1.hand = [ULT7, SPIRIT8]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "コスト7アルティメットを召喚")
    assert(s2.players.p1.trashCards.includes(OKURIKARA) && !s2.players.p1.hand.includes(OKURIKARA), "コスト7アルティメット召喚では戻らない")
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "コスト8スピリットを召喚")
    assert(s2.players.p1.trashCards.includes(OKURIKARA) && !s2.players.p1.hand.includes(OKURIKARA), "コスト8スピリット召喚では戻らない")
}

console.log("=== 完了: part1536 ===")
