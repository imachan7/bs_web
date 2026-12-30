// smoke パート2351（BS50-072 カムナビノミコト：バーストへの2コスト支払い・Q7971・節1バースト。REST_PARTS_gw16.md）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const TARGET = "BS50-072" // カムナビノミコト（青・スピリット・コスト7）
const TENKAIHOU = "BS49-X06" // 轟海覇神ヤマタハイドラノカミ（青・スピリット・コスト10・召喚時【天界放：2】）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（スピリット・セット中一切の効果を受けない・ライフ減少後バースト）
const MAGIC_BURST = "BS14-099" // 武迅衝（緑・マジック・相手の召喚時発揮後バースト）
const SUMMON_LOW = "BS01-007" // ハンマドレイク（赤・スピリット・コスト2・召喚時効果あり・地竜）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "カムナビノミコト" && getCard(TARGET).type === "spirit", "TARGETはカムナビノミコト")
    assert(getCard(ALEX).name === "選ばれし探索者アレックス" && getCard(ALEX).type === "spirit", "ALEXは選ばれし探索者アレックス")
    assert(getCard(MAGIC_BURST).name === "武迅衝" && getCard(MAGIC_BURST).type === "magic", "MAGIC_BURSTはマジックのバースト")
    assert(getCard(SUMMON_LOW).name === "ハンマドレイク" && getCard(SUMMON_LOW).cost === 2, "SUMMON_LOWはコスト2の召喚時効果持ち")
    assert(getCard(TENKAIHOU).name === "轟海覇神ヤマタハイドラノカミ" && getCard(TENKAIHOU).cost === 10, "TENKAIHOUはコスト10の召喚時効果持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function triggerTenkaihou(s: GameState): void {
    const prevInteractive = s.interactiveTargets
    s.interactiveTargets = false
    s.players.p1.hand = [TENKAIHOU]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "【天界放】を発揮")
    s.interactiveTargets = prevInteractive
}

console.log("=== 1. 相手のスピリットのバーストは、払えば発揮し、断ればトラッシュへ行く（対話あり・BS43-071 Q7971 も確認） ===")
{
    // 1a. 払う場合：BS43-071（セット中は効果を受けない）でも2コスト確認が出て、払えば召喚される
    const s = game("burst-pay-alex", true)
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)
    placeBurst(s, "p2", ALEX)
    s.players.p2.reserve = 4
    s.players.p2.soulCore = null

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: kamunabi.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")

    // バースト発動確認 → 発動する
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("バースト"), "1a: バースト発動確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1a: バーストを発動する")

    // 2コスト支払いの確認（Q7971：セット中効果を受けないBS43-071でも掛かる）→ 支払う
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("2コスト"), `1a: 2コスト支払いの確認が出る（実際: ${s.pendingChoice?.prompt}）`)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1a: 2コストを支払う")
    assert(s.players.p2.trashCores === 2, `1a: 2コストがトラッシュへ支払われた（実際: ${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve === reserveBefore - 2, `1a: 支払い分コアが減っている（実際: ${s.players.p2.reserve}）`)
    // 支払いが完了し、BS43-071 が召喚される（維持コア選択やドロー/コア選択が出たら進める）
    for (let step = 0; step < 10 && s.pendingChoice; step++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            assert(err === null, `1a: 後続の選択を進める(${pc.prompt}: ${err ?? "ok"})`)
            if (err !== null) break
        } else if (pc.kind === "target" && pc.candidates.length) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            assert(err === null, `1a: 後続の対象選択を進める(${pc.prompt}: ${err ?? "ok"})`)
            if (err !== null) break
        } else {
            console.log("1a pendingChoice:", pc.kind, pc.prompt)
            break
        }
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === ALEX), "1a: 2コスト払ったのでBS43-071が召喚された")
}
{
    // 1b. 断る場合：バースト効果を発揮せずトラッシュへ（召喚もしない）
    const s = game("burst-decline-alex", true)
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)
    placeBurst(s, "p2", ALEX)
    s.players.p2.reserve = 4
    s.players.p2.soulCore = null

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: kamunabi.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")

    assert(s.pendingChoice?.pid === "p2", "1b: バースト発動確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1b: バーストを発動する")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("2コスト"), "1b: 2コスト支払いの確認が出る")
    // 断る（skip）
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "1b: 2コスト支払いを断る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === ALEX), "1b: 断ったので召喚されない")
    assert(s.players.p2.trashCards.includes(ALEX), "1b: 効果を発揮せずトラッシュに置かれた")
    assert(s.players.p2.trashCores === 0, "1b: コストは支払っていない")
}

{
    // 1c. リザーブが足りなくても、フィールドのコアと合わせて2コスト払える
    const s = game("burst-pay-field", true)
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)
    placeBurst(s, "p2", ALEX)
    putOnField(s, "p2", TARGET, 4)
    s.players.p2.reserve = 0
    s.players.p2.soulCore = null
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kamunabi.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.reserve < 2, "1c: リザーブだけでは2コストに足りない")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("2コスト"), "1c: 払えるので2コスト支払いの確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    for (let step = 0; step < 10 && s.pendingChoice; step++) {
        const pc = s.pendingChoice
        const err = handleAction(s, pc.pid, pc.kind === "option" ? { type: "resolveChoice", option: pc.options![0]! } : { type: "resolveChoice", instanceId: pc.candidates[0]! })
        if (err !== null) break
    }
    // このバーストでターンが進み、トラッシュのコアはリザーブへ戻るので、払った数はログで見る
    assert(s.log.filter((l) => l.includes("コア1個をトラッシュに置いた")).length === 2, "1c: フィールドから2コスト払った")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === ALEX), "1c: 召喚された")
}

console.log("=== 2. マジックのバーストには掛からない ===")
{
    const s = game("magic-burst-exempt", true)
    const kamunabi = putOnField(s, "p1", TARGET, 1)
    putOnField(s, "p1", GW_RED, 4)
    triggerTenkaihou(s)
    placeBurst(s, "p2", MAGIC_BURST)
    s.players.p2.reserve = 0 // 0コアでもマジックのバーストは発揮する
    s.players.p2.soulCore = null

    // p1 が召喚時効果を持つスピリットを召喚 → p2 のマジックバースト（武迅衝）が発動
    s.players.p1.hand = [SUMMON_LOW]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "2: 召喚時効果持ちを召喚")
    // ハンマドレイクの召喚時効果（自分のコア1個ボイド）が出たら進める
    for (let step = 0; step < 10 && s.pendingChoice && s.pendingChoice.pid === "p1"; step++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            const err = handleAction(s, "p1", { type: "resolveChoice", option: pc.options[0]! })
            assert(err === null, `2: p1の選択を進める(${err ?? "ok"})`)
            if (err !== null) break
        } else if (pc.kind === "target" && pc.candidates.length) {
            const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! })
            assert(err === null, `2: p1の対象選択を進める(${err ?? "ok"})`)
            if (err !== null) break
        } else {
            break
        }
    }
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("バースト"), "2: マジックバースト発動確認")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "2: マジックバーストを発動")
    // 2コスト確認は出ず、相手スピリット1体を疲労させる対象選択（または疲労完了）へ進む
    if (s.pendingChoice) {
        assert(!s.pendingChoice.prompt.includes("2コスト"), `2: マジックバーストには2コスト確認が出ない（実際: ${s.pendingChoice.prompt}）`)
        if (s.pendingChoice.kind === "target" && s.pendingChoice.candidates.length > 0) {
            assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "2: 相手スピリットを疲労対象に選ぶ")
        }
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.isRested), "2: 0コアでもマジックのバースト効果が発揮して疲労した")
}

console.log("=== 3. 節1（バースト）：破壊できたときはコア2個を置き召喚／破壊できなかったときはコアを置かず召喚 ===")
{
    // 3a. 破壊できたとき：コスト8以下の相手スピリットを破壊し、自分の地竜スピリットにボイドからコア2個を置いて召喚
    const s = game("burst-e1-destroy-ok")
    const ally = putOnField(s, "p2", VANILLA, 1) // 地竜スピリット（コア1）
    placeBurst(s, "p2", TARGET)
    s.players.p1.hand = [SUMMON_LOW] // コスト2（コスト8以下）・召喚時効果あり
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "3a: 相手がコスト2の召喚時効果持ちを召喚")

    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === SUMMON_LOW), "3a: コスト8以下の相手スピリットが破壊された")
    assert(ally.cores === 3, `3a: 地竜スピリットにボイドからコア2個が置かれた（1→3、実際: ${ally.cores}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TARGET), "3a: カムナビノミコトが召喚された")
}
{
    // 3b. 破壊できなかったとき（コスト10のスピリットのみ）：コアを置かず、召喚はする
    const s = game("burst-e1-destroy-none")
    const ally = putOnField(s, "p2", VANILLA, 1) // 地竜スピリット（コア1）
    placeBurst(s, "p2", TARGET)
    s.players.p1.hand = [TENKAIHOU] // コスト10（コスト8以下ではない）・召喚時効果あり
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "3b: 相手がコスト10の召喚時効果持ちを召喚")

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TENKAIHOU), "3b: コスト10なので破壊されない")
    assert(ally.cores === 1, `3b: 破壊できなかったのでコアは置かれない（1のまま、実際: ${ally.cores}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TARGET), "3b: 破壊できなくても召喚はする")
}

console.log("すべてのチェックに合格しました 🎉（part2351）")
