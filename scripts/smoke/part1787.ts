// smoke パート1787（BSC28 u03：N1 keywordRevealCostMod・F7 burst placeSelfOnField thenPay 排他・F11 呪歌＋ownFieldMagicTypeTag、および7枚の全効果発火）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { instanceSymbolUnits } from "../../shared/rules"

const C051 = "BSC28-051" // 思い出の修学旅行（黄・ネクサス・コスト3）
const C057 = "BSC28-057" // イージーダンス（黄・マジック・コスト4・【タイプ：歌】）
const CX04 = "BSC28-X04" // ［儚き闇姫］リアス・ウロヴォルン（黄・スピリット・コスト8・【呪歌】）
const C020 = "BSC28-020" // ［学園制服］ナナカ・シロナガ（黄・スピリット・コスト9）
const C025 = "BSC28-025" // ［学園制服］セイナ・リューミン（黄・スピリット・コスト8）
const C026 = "BSC28-026" // ［学園制服］ソニア・A・ワスプ（黄・スピリット・コスト2・【フレンド：2/4/6】）
const C027 = "BSC28-027" // ［音速の歌姫］ソニア・A・ワスプ（黄・スピリット・コスト6）
const C028 = "BSC28-028" // ［学園制服］リアス・ウロヴォルン（黄・スピリット・コスト4・028-e1 は【フレンド】持ちへ破壊時の【フレンド】を与える）
const C006 = "BSC28-006" // ［学園制服］バンリ・ソラ（黄・スピリット・コスト5・Lv1から【フレンド：5/6/7】）
const DIVA_C3 = "BSC28-004" // ［学園制服］エマ・ジーン（黄・詩姫・コスト3）
const DIVA_C5 = "BSC28-005" // ［みんなのお姉さん］エマ・ジーン（黄・詩姫・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BIG_SPIRIT = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・BPは高レベルで上回る）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C051).name === "思い出の修学旅行" && getCard(C051).type === "nexus", "051は思い出の修学旅行")
    assert(getCard(C057).name === "イージーダンス" && getCard(C057).type === "magic", "057はイージーダンス")
    assert(getCard(CX04).name === "［儚き闇姫］リアス・ウロヴォルン" && getCard(CX04).type === "spirit", "X04はリアス・ウロヴォルン")
    assert(getCard(C020).name === "［学園制服］ナナカ・シロナガ" && getCard(C020).cost === 9, "020はナナカ・シロナガ")
    assert(getCard(C025).name === "［学園制服］セイナ・リューミン" && getCard(C025).cost === 8, "025はセイナ・リューミン")
    assert(getCard(C026).name === "［学園制服］ソニア・A・ワスプ" && getCard(C026).cost === 2, "026は学園制服ソニア")
    assert(getCard(C027).name === "［音速の歌姫］ソニア・A・ワスプ" && getCard(C027).cost === 6, "027は音速の歌姫ソニア")
    assert(getCard(C028).name === "［学園制服］リアス・ウロヴォルン" && getCard(C028).cost === 4, "028は学園制服リアス")
    assert(getCard(C006).name === "［学園制服］バンリ・ソラ" && getCard(C006).cost === 5, "006は学園制服バンリ")
    assert(getCard(DIVA_C3).cost === 3 && getCard(DIVA_C3).family.includes("詩姫"), "004はコスト3の詩姫")
    assert(getCard(DIVA_C5).cost === 5 && getCard(DIVA_C5).family.includes("詩姫"), "005はコスト5の詩姫")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N1（対話あり・Q23629/Q23630）：思い出の修学旅行Lv2のソウルコア1個をトラッシュへ置き、コスト5を-1してフレンド2/4/6で召喚 ===")
{
    const s = game("n1-interactive-minus", true)
    const nexus = putNexus(s, "p1", C051, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nexus.instanceId })
    assert(nexus.cores === 1 && s.players.p1.soulCore?.zone === "instance", "ネクサスにソウルコア1個のみ（Lv2）")
    const friend = put(s, "p1", C026, 2)
    s.players.p1.deck.unshift(DIVA_C5)
    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: friend.instanceId }) === null, "アタック宣言が通る")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "フレンドの発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "フレンド発動を承認")
    // N1 コスト変更確認（+1 / -1）が出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "N1のコスト変更確認が出る")
    const minusOpt = s.pendingChoice!.options!.find((o) => o.includes("-1"))
    const plusOpt = s.pendingChoice!.options!.find((o) => o.includes("+1"))
    assert(minusOpt !== undefined && plusOpt !== undefined, "+1と-1の両方が選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: minusOpt! }) === null, "-1を選ぶ")
    // Q23630: ソウルコアがトラッシュへ移り、ネクサスは0コア(Lv1)になったが、コスト5→4で召喚候補に出る
    assert(s.players.p1.soulCore?.zone === "trash" && nexus.cores === 0, "ソウルコアがトラッシュに置かれネクサスは0コアになる")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "コスト4扱いで召喚候補の選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null, "召喚するカードを選ぶ")
    // 置くコア数を選択して召喚完了
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコア数を選ぶ")
    }
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === DIVA_C5)
    assert(summoned !== undefined && summoned.isRested === true, "コスト5の詩姫が-1されて疲労状態で召喚された")
}

console.log("=== 2. N1（対話あり・+1 選択）：コスト3を+1してコスト4としてフレンド2/4/6で召喚 ===")
{
    const s = game("n1-interactive-plus", true)
    const nexus = putNexus(s, "p1", C051, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nexus.instanceId })
    const friend = put(s, "p1", C026, 2)
    s.players.p1.deck.unshift(DIVA_C3)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: friend.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    const plusOpt = s.pendingChoice!.options!.find((o) => o.includes("+1"))!
    handleAction(s, "p1", { type: "resolveChoice", option: plusOpt })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "コスト3が+1されてコスト4で召喚候補に出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
    if (s.pendingChoice && s.pendingChoice.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DIVA_C3), "コスト3の詩姫が+1されて召喚された")
}

console.log("=== 3. N1 動かない場面（ソウルコアが無い／断った場合）＋ 051-1（配置）・051-2（手札回収） ===")
{
    // (a) 通常コア1個（ソウルコア無し）のLv2では N1 は出ず、コスト3は召喚されず 051-2 で手札へ加わる
    const s = game("n1-no-soul", true)
    putNexus(s, "p1", C051, 1) // 通常コアのみ（ソウルコアはリザーブ）
    const friend = put(s, "p1", C026, 2)
    s.players.p1.deck.unshift(DIVA_C3)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: friend.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice === null, "ソウルコアが無ければコスト変更の確認は出ない")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === DIVA_C3), "コスト3は召喚されない")
    assert(s.players.p1.hand.includes(DIVA_C3), "051-2：フレンドで破棄されるカードを手札に加えた")

    // (b) 対話でコスト変更を断るとソウルコアは動かず召喚できない
    const sDecline = game("n1-decline", true)
    const nexusD = putNexus(sDecline, "p1", C051, 0)
    moveSoulCore(sDecline.players.p1, { zone: "instance", instanceId: nexusD.instanceId })
    const friendD = put(sDecline, "p1", C026, 2)
    sDecline.players.p1.deck.unshift(DIVA_C3)
    sDecline.phase = "attack"
    sDecline.turnPlayer = "p1"
    handleAction(sDecline, "p1", { type: "attack", instanceId: friendD.instanceId })
    handleAction(sDecline, "p1", { type: "resolveChoice", option: sDecline.pendingChoice!.options![0]! })
    assert(sDecline.pendingChoice !== null && sDecline.pendingChoice.kind === "option", "N1確認が出る")
    handleAction(sDecline, "p1", { type: "resolveChoice" }) // 断る
    assert(sDecline.players.p1.soulCore?.zone === "instance", "断ったのでソウルコアはネクサスに残る")
    assert(!sDecline.players.p1.field.spirits.some((x) => x.cardId === DIVA_C3), "断ったのでコスト3は召喚されない")

    // (c) 051-1：自分のフレンドで思い出の修学旅行自身がオープンされたらコストを支払わずに配置できる
    const s2 = game("n1-openedby", false)
    const friend2 = put(s2, "p1", C026, 2)
    s2.players.p1.deck.unshift(C051)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    handleAction(s2, "p1", { type: "attack", instanceId: friend2.instanceId })
    assert(s2.players.p1.field.nexuses.some((n) => n.cardId === C051), "051-1：フレンドでオープンされた思い出の修学旅行が配置された")
}

console.log("=== 4. F7（対話あり・Q26180）：イージーダンスのバーストでフィールドに置くと thenPay は出ない ===")
{
    const s = game("f7-place-blocks-thenpay", true)
    const oppAtk = put(s, "p2", VANILLA, 1)
    const myCostume = put(s, "p1", C027, 1, true)
    placeBurst(s, "p1", C057)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "バースト発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "バースト発動を承認")
    // placeSelfOnField ask 確認 → 「置く」を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("フィールドに置きますか"), "フィールド置き確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "置く" }) === null, "フィールドに置くを選ぶ")
    // F7：フィールドに置いたので thenPay の確認は出ない！
    assert(s.pendingChoice === null, "F7：フィールドに置いた直後は thenPay の確認が出ない")
    assert(s.players.p1.field.magics.some((m) => m.cardId === C057), "イージーダンスがフィールドに置かれた")
    assert(s.players.p1.burst === null && !s.players.p1.trashCards.includes(C057), "バーストエリアは空でトラッシュには行かない")
    assert(myCostume.isRested === true, "フラッシュ効果は発揮していない")
    // ライフガードが効いていることも確認
    const lifeBefore = s.players.p1.life
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === lifeBefore, "バーストのライフガードで相手スピリットのアタックではライフが減らない")
}

console.log("=== 5. F7（対話あり）：フィールドに置かないを選んだら thenPay が出てフラッシュ効果を発揮できる ===")
{
    const s = game("f7-decline-allows-thenpay", true)
    const oppAtk = put(s, "p2", VANILLA, 1)
    const myCostume = put(s, "p1", C027, 1, true)
    // 既に別コピーのイージーダンスがフィールドに置いてあっても、今回のバーストを置かなければ thenPay が出る
    putFieldMagic(s, "p1", C057)
    placeBurst(s, "p1", C057)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("フィールドに置きますか"), "フィールド置き確認が出る")
    // 置かない（スキップ）
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "フィールドに置かないを選ぶ")
    // thenPay が出る！
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("コスト") && s.pendingChoice.prompt.includes("発揮しますか"), "置かないを選んだので thenPay 確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "thenPay を承認")
    // フラッシュ効果：衣装1体回復 → フィールド置き確認 → 断る
    if (s.pendingChoice && s.pendingChoice.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: myCostume.instanceId })
    }
    if (s.pendingChoice && s.pendingChoice.prompt.includes("フィールドに置きますか")) {
        handleAction(s, "p1", { type: "resolveChoice" })
    }
    assert(myCostume.isRested === false, "thenPay のフラッシュ効果で衣装スピリットが回復した")
}

console.log("=== 6. F11（Q12084）：【呪歌】は【歌】マジックがある間だけ相手各ステップ開始時にBP以下をデッキ下へ戻す ===")
{
    // 動く場面：【歌】マジックあり・相手スピリットBP <= リアスBP
    const s = game("f11-works", false)
    const rias = put(s, "p1", CX04, 1) // Lv1 BP5000
    putFieldMagic(s, "p1", C057) // 【タイプ：歌】
    const oppLow = put(s, "p2", VANILLA, 1) // BP1000
    s.turnPlayer = "p2"
    s.phase = "start"
    fireStepTriggers(s, "start", undefined, "enter", "before")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "【呪歌】でBP以下の相手スピリットがデッキ下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻っている")

    // 動かない場面①：【歌】マジックがフィールドに無い
    const s2 = game("f11-no-song", false)
    put(s2, "p1", CX04, 1)
    const oppLow2 = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "start"
    fireStepTriggers(s2, "start", undefined, "enter", "before")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppLow2.instanceId), "【歌】マジックが無ければ【呪歌】は発揮しない")

    // 動かない場面②：相手スピリットのBPがリアスより高い
    const s3 = game("f11-high-bp", false)
    put(s3, "p1", CX04, 1) // Lv1 BP5000
    putFieldMagic(s3, "p1", C057)
    const oppHigh = put(s3, "p2", BIG_SPIRIT, 5) // Lv3 BP9000
    s3.turnPlayer = "p2"
    s3.phase = "start"
    fireStepTriggers(s3, "start", undefined, "enter", "before")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "BPが高い相手スピリットは戻せない")

    // X04-2：アタックステップ中に相手によってリアス・ウロヴォルンが破壊されたら相手ライフ1個をボイドへ
    const s4 = game("x04-e2", false)
    const riasLv2 = put(s4, "p1", CX04, 2)
    s4.phase = "attack"
    s4.turnPlayer = "p2"
    const p2LifeBefore = s4.players.p2.life
    destroySpirit(s4, "p1", riasLv2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.players.p2.life === p2LifeBefore - 1, "X04-2：リアス破壊で相手ライフ1個をボイドへ置いた")
    assert(rias.cardId === CX04, "リアスの参照確認")
}

console.log("=== 7. 残りのカード効果の発火確認（020・025・026・027） ===")
{
    // 020-1：フレンドで召喚されたときコスト8以下の相手スピリットすべてを手札へ戻す
    const s20 = game("c020", false)
    const nanaka = put(s20, "p1", C020, 4) // Lv3
    nanaka.summonedBy = "friend"
    const oppC1 = put(s20, "p2", VANILLA, 1)
    const oppC9 = put(s20, "p2", C020, 1)
    fireSummonTrigger(s20, "p1", nanaka)
    assert(!s20.players.p2.field.spirits.some((x) => x.instanceId === oppC1.instanceId), "020-1：コスト8以下が手札に戻った")
    assert(s20.players.p2.field.spirits.some((x) => x.instanceId === oppC9.instanceId), "020-1：コスト9は戻らない")
    // 020-2：Lv3アタック時、アブソリューツ2体につき黄シンボル+1
    put(s20, "p1", C020, 1) // アブソリューツ2体目
    s20.phase = "attack"
    s20.turnPlayer = "p1"
    handleAction(s20, "p1", { type: "attack", instanceId: nanaka.instanceId })
    assert(instanceSymbolUnits(nanaka).length === 2, "020-2：アブソリューツ2体で黄シンボル+1（計2）")

    // 025-1（Q12051）：回復状態でも召喚時で相手スピリットを疲労させる
    const s25 = game("c025", false)
    const seina = put(s25, "p1", C025, 3) // Lv2・回復状態
    const oppSp = put(s25, "p2", VANILLA, 1)
    fireSummonTrigger(s25, "p1", seina)
    assert(oppSp.isRested === true, "025-1：回復状態でも相手スピリットを疲労させた")
    // 025-2：Lv2アタック時、【歌】3枚以上でトラッシュのコア2個を自身に置き回復
    putFieldMagic(s25, "p1", C057)
    putFieldMagic(s25, "p1", C057)
    putFieldMagic(s25, "p1", C057)
    s25.players.p1.trashCores = 2
    s25.phase = "attack"
    s25.turnPlayer = "p1"
    handleAction(s25, "p1", { type: "attack", instanceId: seina.instanceId })
    assert(seina.isRested === false && seina.cores === 5, "025-2：トラッシュ2コアを自身に置いて回復した")

    // 026-1（破壊時）・026-2（消滅時）：ボイドから1コアをトワイライトゴシックへ置き自身を手札へ戻す
    const s26d = game("c026-destroy", false)
    const soniaD = put(s26d, "p1", C026, 1)
    const allyD = put(s26d, "p1", C025, 1)
    destroySpirit(s26d, "p1", soniaD.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s26d.players.p1.hand.includes(C026) && allyD.cores === 2, "026-1：相手破壊時にボイド1コア置いて手札に戻った")

    const s26v = game("c026-vanish", false)
    const soniaV = put(s26v, "p1", C026, 1)
    const allyV = put(s26v, "p1", C025, 1)
    s26v.currentEffectSource = { pid: "p2", type: "spirit" }
    destroySpirit(s26v, "p1", soniaV.instanceId, "deplete", { sourcePid: "p2", sourceType: "spirit" })
    delete s26v.currentEffectSource
    assert(s26v.players.p1.hand.includes(C026) && allyV.cores === 2, "026-2：相手消滅時にボイド1コア置いて手札に戻った")

    // 027-1（召喚時）・027-2（アタック時）・027-3（Lv3フラッシュで歌を手札に戻して回復）
    const s27 = game("c027", false)
    const sonic = put(s27, "p1", C027, 3) // Lv3
    const oppA = put(s27, "p2", VANILLA, 1)
    const oppB = put(s27, "p2", VANILLA, 1)
    fireSummonTrigger(s27, "p1", sonic)
    assert(oppA.isRested || oppB.isRested, "027-1：召喚時で相手スピリット1体を疲労させた")
    putFieldMagic(s27, "p1", C057)
    s27.phase = "attack"
    s27.turnPlayer = "p1"
    handleAction(s27, "p1", { type: "attack", instanceId: sonic.instanceId })
    assert(oppA.isRested && oppB.isRested, "027-2：アタック時でもう1体も疲労させた")
    handleAction(s27, "p2", { type: "pass" })
    assert(handleAction(s27, "p1", { type: "activateAbility", instanceId: sonic.instanceId, effectId: "BSC28-027-e3" }) === null, "027-3：フラッシュ起動が通った")
    assert(!sonic.isRested && s27.players.p1.hand.includes(C057), "027-3：フラッシュで歌を手札に戻して回復した")
}

console.log("=== 8. BSC28-028-e1（#1753）：【フレンド】持ちへ与えた『破壊時』【フレンド】が発揮する／Lvが足りなければ発揮しない ===")
{
    // 動く場面：028 Lv1＋006 Lv1（Lv1から【フレンド：5/6/7】）。006 が相手に破壊されると
    // 付与された『破壊時』で【フレンド】を発揮し、コスト5の詩姫を疲労状態で召喚する。
    // 【フレンド】の見出しが『アタック時』でも、発揮させる側（fireEffect keyword 枝）は誘発の種類を問わない
    const s = game("c028-e1-works", false)
    put(s, "p1", C028, 1)
    const banri = put(s, "p1", C006, 1)
    s.players.p1.deck.unshift(DIVA_C5)
    destroySpirit(s, "p1", banri.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === DIVA_C5)
    assert(summoned !== undefined && summoned.isRested === true, "028-e1：破壊時に【フレンド】を発揮してコスト5の詩姫を疲労状態で召喚した")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === banri.instanceId), "028-e1：破壊された006は場を離れている")

    // 動かない場面（Q12055）：026 は Lv2 で【フレンド】を持つので、Lv1で破壊されても発揮しない。
    // 自身の『相手による破壊時』（手札に戻る）だけが発揮し、デッキはオープンされない
    const s2 = game("c028-e1-lv1-no-friend", false)
    put(s2, "p1", C028, 1)
    const sonia = put(s2, "p1", C026, 1)
    s2.players.p1.deck.unshift(DIVA_C5)
    const deckBefore = s2.players.p1.deck.length
    destroySpirit(s2, "p1", sonia.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.deck.length === deckBefore && s2.players.p1.deck[0] === DIVA_C5, "028-e1：Lv1では【フレンド】を持たないのでデッキをオープンしない（Q12055）")
    assert(s2.players.p1.hand.includes(C026), "028-e1：026自身の破壊時で手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part1787）")
