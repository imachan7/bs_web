// smoke パート1653（BS35 u07：F15 trashReturnAtStep.condition.ownSpiritMatches／F16 usableAtOpponentAttackStart／BS35-052 symbolAddGrant counter.div）
import {
    act,
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    timedHas,
} from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const ROPE = "BS35-094" // マジックロープ（白・マジック・コスト2）
const SUIKADON = "BS35-052" // 果物人スイカドン（黄・スピリット・コスト5・漂精）
const SPHINX = "BS35-051" // 賢獣スピンクス（黄・スピリット・コスト5・想獣）
const TRICKSTER = "BS35-053" // サーキットプリンセス トリックスター（黄・スピリット・コスト6・道化）
const PATISSIERE = "BS35-054" // 美食の妖精パティシエール（黄・スピリット・コスト6・楽族）
const SWEETS = "BS35-055" // 美食の妖精スィーツ（黄・スピリット・コスト7・楽族）
const KITCHEN = "BS35-081" // キッチンヘンジの遺跡（黄・ネクサス・コスト3）
const CARPET = "BS35-098" // フライングカーペット（黄・マジック・コスト4）

const JUKKAN = "BS35-011" // 戊の戦馬サラブレード（十冠・スピリット）
const SHINOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（神皇・スピリット）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ROPE).name === "マジックロープ" && getCard(ROPE).type === "magic", "BS35-094 はマジックロープ")
    assert(getCard(SUIKADON).name === "果物人スイカドン" && getCard(SUIKADON).type === "spirit", "BS35-052 は果物人スイカドン")
    assert(getCard(SPHINX).name === "賢獣スピンクス" && getCard(SPHINX).type === "spirit", "BS35-051 は賢獣スピンクス")
    assert(getCard(TRICKSTER).name === "サーキットプリンセス トリックスター" && getCard(TRICKSTER).type === "spirit", "BS35-053 はトリックスター")
    assert(getCard(PATISSIERE).name === "美食の妖精パティシエール" && getCard(PATISSIERE).type === "spirit", "BS35-054 はパティシエール")
    assert(getCard(SWEETS).name === "美食の妖精スィーツ" && getCard(SWEETS).type === "spirit", "BS35-055 はスィーツ")
    assert(getCard(KITCHEN).name === "キッチンヘンジの遺跡" && getCard(KITCHEN).type === "nexus", "BS35-081 はキッチンヘンジの遺跡")
    assert(getCard(CARPET).name === "フライングカーペット" && getCard(CARPET).type === "magic", "BS35-098 はフライングカーペット")
    assert(getCard(JUKKAN).family.includes("十冠"), "BS35-011 は十冠を持つ")
    assert(getCard(SHINOU).family.includes("神皇"), "BS35-X03 は神皇を持つ")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058 はアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 はバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.hand = []
    s.players.p2.hand = []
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== §1 F15 trashReturnAtStep.condition.ownSpiritMatches（BS35-094 マジックロープ） ===")
{
    // 動く：神皇/十冠の自分のスピリットがいるとき、自分のエンドステップにトラッシュのマジックロープ1枚が手札に戻る（同名2枚目は同ターンに戻らない）
    const s1 = game("p1653-f15-ok", false)
    put(s1, "p1", SHINOU, 1)
    s1.players.p1.trashCards.push(ROPE, ROPE)
    s1.phase = "end"
    fireStepTriggers(s1, "end")
    assert(s1.players.p1.hand.filter((id) => id === ROPE).length === 1, "神皇がいるとき、エンドステップにマジックロープが1枚だけ手札に戻る")
    assert(s1.players.p1.trashCards.filter((id) => id === ROPE).length === 1, "同名2枚目はトラッシュに残る")
    // 同じターンに追加のエンドステップが来てもターン1回なので2枚目は戻らない
    fireStepTriggers(s1, "end")
    assert(s1.players.p1.hand.filter((id) => id === ROPE).length === 1, "同じターンには2枚目は戻らない")

    // 動く：十冠の自分のスピリットでも戻る
    const s2 = game("p1653-f15-jukkan", false)
    put(s2, "p1", JUKKAN, 1)
    s2.players.p1.trashCards.push(ROPE)
    s2.phase = "end"
    fireStepTriggers(s2, "end")
    assert(s2.players.p1.hand.includes(ROPE), "十冠がいるときもマジックロープが手札に戻る")

    // 動かない：神皇/十冠の自分のスピリットがいないときは戻らない（相手にいてもダメ）
    const s3 = game("p1653-f15-ng", false)
    put(s3, "p1", VANILLA, 1)
    put(s3, "p2", SHINOU, 1)
    s3.players.p1.trashCards.push(ROPE)
    s3.phase = "end"
    fireStepTriggers(s3, "end")
    assert(!s3.players.p1.hand.includes(ROPE) && s3.players.p1.trashCards.includes(ROPE), "神皇/十冠の自分のスピリットがいなければ戻らない")
}

console.log("=== §2 F16 usableAtOpponentAttackStart（BS35-094 マジックロープ：対話あり・nextPhase） ===")
{
    const s = game("p1653-f16-interactive", true)
    const sp1 = put(s, "p1", VANILLA, 1)
    const ult1 = putUltimate(s, "p1", ULTIMATE, 1)
    s.players.p2.hand.push(ROPE)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行する")
    assert(s.phase === "attack", "アタックステップに入っている")
    assert(!!s.pendingChoice?.provocationUse && s.pendingChoice.provocationUse.atAttackStart === true && s.pendingChoice.pid === "p2", "相手のアタックステップ開始時にマジックロープの確認が出る")
    const useOpt = s.pendingChoice!.options![0]!
    assert(act(s, "p2", { type: "resolveChoice", option: useOpt }) === null, "使用するを選ぶ")
    // 対象選択でアルティメットを指定して再開する
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(ult1.instanceId), "アルティメットも指定候補に入る")
    assert(act(s, "p2", { type: "resolveChoice", instanceId: ult1.instanceId }) === null, "アルティメットを指定する")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.trashCards.includes(ROPE) && !s.players.p2.hand.includes(ROPE), "マジックロープが使用されてトラッシュに置かれる")
    assert(timedHas(s, ult1, "mustAttack") && !timedHas(s, sp1, "mustAttack"), "指定したアルティメットに mustAttack が掛かる")
    assert(act(s, "p1", { type: "endTurn" }) !== null, "指定されたアルティメットがアタックするまでターンを終えられない")
    // Q25481：最初にアタックする必要はないので、別のスピリットが先にアタックできる
    assert(act(s, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "指定されていないスピリットが先にアタックできる")
}

console.log("=== §3 F16 usableAtOpponentAttackStart（メインからの直接 endTurn：使用で停止／辞退で終了） ===")
{
    const sUse = game("p1653-f16-endturn-use", true)
    const sp = put(sUse, "p1", VANILLA, 1)
    sUse.players.p2.hand.push(ROPE)
    assert(act(sUse, "p1", { type: "endTurn" }) === null, "メインから直接ターン終了する")
    assert(!!sUse.pendingChoice?.provocationUse && sUse.pendingChoice.pid === "p2", "確認が出る")
    assert(act(sUse, "p2", { type: "resolveChoice", option: sUse.pendingChoice!.options![0]! }) === null, "使用する")
    if (sUse.pendingChoice?.pid === "p2") {
        assert(act(sUse, "p2", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "対象を選ぶ")
    }
    assert(sUse.turnPlayer === "p1" && sUse.phase === "attack", `使用したらターンが終わらずアタックステップで止まる（${sUse.turnPlayer}/${sUse.phase}）`)
    assert(timedHas(sUse, sp, "mustAttack"), "指定したスピリットに mustAttack が掛かっている")

    const sDecline = game("p1653-f16-endturn-decline", true)
    put(sDecline, "p1", VANILLA, 1)
    sDecline.players.p2.hand.push(ROPE)
    assert(act(sDecline, "p1", { type: "endTurn" }) === null, "メインから直接ターン終了する")
    assert(!!sDecline.pendingChoice?.provocationUse, "確認が出る")
    assert(act(sDecline, "p2", { type: "resolveChoice" }) === null, "使わないを選ぶ")
    assert(sDecline.players.p2.hand.includes(ROPE), "手札に残る")
    assert(sDecline.turnPlayer === "p2", `使わなければそのままターンが終わる（${sDecline.turnPlayer}）`)
}

console.log("=== §4 F16 usableAtOpponentAttackStart（動かない場面：手札以外／対象なし／コスト不足） ===")
{
    // トラッシュ・手元からは開始時使用できない
    const sNotHand = game("p1653-f16-not-hand", true)
    put(sNotHand, "p1", VANILLA, 1)
    sNotHand.players.p2.trashCards.push(ROPE)
    sNotHand.players.p2.tegamoto.push(ROPE)
    assert(act(sNotHand, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(sNotHand.pendingChoice === null, "手札以外（トラッシュ・手元）からは開始時使用の確認が出ない")

    // 対象（相手スピリット/アルティメット）がいないときは確認が出ない
    const sNoTarget = game("p1653-f16-no-target", true)
    sNoTarget.players.p2.hand.push(ROPE)
    assert(act(sNoTarget, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(sNoTarget.pendingChoice === null, "対象がいないときは確認が出ない")

    // コストを払えないときは確認が出ない
    const sNoCore = game("p1653-f16-no-core", true)
    put(sNoCore, "p1", VANILLA, 1)
    sNoCore.players.p2.hand.push(ROPE)
    sNoCore.players.p2.reserve = 0
    assert(act(sNoCore, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(sNoCore.pendingChoice === null, "コストを払えないときは確認が出ない")
}

console.log("=== §5 BS35-052 果物人スイカドン（symbolAddGrant + counter.div：3体につき黄シンボル+1） ===")
{
    const s = game("p1653-suikadon", false)
    const suika = put(s, "p1", SUIKADON, 1) // Lv1（漂精1体）
    put(s, "p1", SUIKADON, 1) // 漂精2体
    put(s, "p1", SUIKADON, 1) // 漂精3体
    assert(instanceSymbolCount(suika) === 1, "Lv1 では漂精3体いてもシンボルは追加されない（1）")

    suika.cores = 2 // Lv2（漂精3体 → +1 で合計2）
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(suika) === 2, "Lv2 で漂精3体のとき黄シンボル+1（合計2）")

    // 2体に減ると追加されない
    s.players.p1.field.spirits.pop()
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(suika) === 1, "漂精2体以下ではシンボルは追加されない（1）")

    // 6体に増やすと +2（合計3）
    put(s, "p1", SUIKADON, 1)
    put(s, "p1", SUIKADON, 1)
    put(s, "p1", SUIKADON, 1)
    put(s, "p1", SUIKADON, 1)
    assert(s.players.p1.field.spirits.length === 6, "漂精が6体いる")
    assert(instanceSymbolCount(suika) === 3, "Lv2 で漂精6体のとき黄シンボル+2（合計3）")
}

console.log("すべてのチェックに合格しました 🎉（part1653）")
