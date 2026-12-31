// smoke パート2328（BS50-049 ヴィシュナーガ・ヴィヤーカラナ：F50-13・Q7947〜Q7949）
// - トラッシュ効果（allowFromTrashOnOpponentAttack）：コスト2以下の相手スピリットのアタック時、アタック時効果の解決前に宣言しトラッシュから抜く（Q7949）
// - バースト効果：相手スピリットすべての効果を無効にし（BP強化オーラ等を止める）、BP5000以下の相手スピリット3体をデッキの下に戻し、自身をコストを支払わず召喚する
// - 発動を断ればトラッシュに残り、発動しても召喚しなければトラッシュへ戻る
// - Q7948：トラッシュの BS50-049 とセット済みの「相手のアタック後」バースト（BS15-080）が両方発動するとき、宣言順（BS50-049 が先）に派生まで解決してから次を解決する
// - Q7947：相手が「相手はバーストを発動できない」を発揮していれば、トラッシュの BS50-049 も聞かない
// - コスト3のスピリット／アルティメットのアタックでは誘発しない
// - セット中の通常バースト条件（相手の効果によって相手の手札が増えた後）は通常どおり発動し、セット中は相手コスト2アタックでは発動しない
// - Lv2･Lv3『このスピリットのアタック/ブロック時』ターンに1回、このスピリットは回復する（Lv1 では発揮しない）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { effectiveBp } from "../../shared/rules"

const VISHNAGA = "BS50-049" // ヴィシュナーガ・ヴィヤーカラナ（白・コスト9・Lv1:1/7000, Lv2:3/9000, Lv3:6/14000）
const COST1 = "BS01-002" // ロクケラトプス（コスト1・BP2000）
const COST2 = "BS01-004" // ドラグノ偵察兵（コスト2・Lv1 BP2000）
const COST3 = "BS01-034" // バイ・パイソン（コスト3・スピリット）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット）
const WHITE_BUFF = "BS01-091" // 白スピリット（Lv2: 自分の白スピリットすべてBP+1000、自身BP7000）
const WHITE_3000 = "BS03-043" // 白スピリット（Lv1 BP3000）
const NO_BURST_NEXUS = "BS38-062" // Lv2【封印時】自アタックステップ中 相手はバースト発動不可
const ATK_BURST = "BS15-080" // 光速三段突（バースト：相手のスピリットのアタック後、自スピリットすべてBP+3000）
const DRAW_MAGIC = "BS01-135" // パワーオーラ（フラッシュ：1ドロー）
const LOW = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VISHNAGA).name === "ヴィシュナーガ・ヴィヤーカラナ", "BS50-049")
    assert(getCard(COST2).cost === 2, "BS01-004 はコスト2")
    assert(getCard(COST3).cost === 3, "BS01-034 はコスト3")
    assert(getCard(ULT).type === "ultimate", "BS24-058 はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.burst = null
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passAllFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. Q7949 対話: コスト2スピリットのアタック時にトラッシュから宣言 → 効果無効・BP5000以下3体デッキ下・無料召喚 ===")
{
    const s = game("bs50-049-trash-basic", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", COST2, 1) // コスト2・BP2000
    const low1 = putSpirit(s, "p2", COST1, 1) // BP2000
    const buffed = putSpirit(s, "p2", WHITE_3000, 1) // 素BP3000
    // 白BP+1000のオーラ持ちを3体置く → 通常時は buffed が BP6000（5000超）だが、効果無効で BP3000 に戻りデッキ下へ送れる
    const b1 = putSpirit(s, "p2", WHITE_BUFF, 2)
    const b2 = putSpirit(s, "p2", WHITE_BUFF, 2)
    const b3 = putSpirit(s, "p2", WHITE_BUFF, 2)
    assert(effectiveBp(s, "p2", buffed) === 6000, `1: 発動前は白BP強化で6000（bp=${effectiveBp(s, "p2", buffed)}）`)

    s.players.p1.trashCards = [VISHNAGA]

    const err = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `1: アタック宣言が通る（error=${err ?? ""}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1: p1 にトラッシュバースト発動の確認が出る")

    // 「発動する」（options[0]）
    const yesOpt = s.pendingChoice!.options![0]!
    handleAction(s, "p1", { type: "resolveChoice", option: yesOpt })
    assert(!s.players.p1.trashCards.includes(VISHNAGA), "1: 宣言した時点でトラッシュから抜ける")

    // 対象選択（最大3体まで）：atk, low1, buffed を選ぶ
    for (const target of [atk, low1, buffed]) {
        if (s.pendingChoice?.kind === "target") {
            handleAction(s, "p1", { type: "resolveChoice", instanceId: target.instanceId })
        }
    }
    // 順番選択や召喚確認が出たら進める
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIds?.length) {
            handleAction(s, pc.pid, { type: "resolveChoice", order: [...pc.cardIds] })
        } else {
            break
        }
    }

    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "1: コスト2アタッカーがデッキ下に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low1.instanceId), "1: BP2000がデッキ下に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === buffed.instanceId), "1: 効果無効でBP3000に戻った白スピリットもデッキ下に戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === b1.instanceId) && s.players.p2.field.spirits.some((sp) => sp.instanceId === b2.instanceId) && s.players.p2.field.spirits.some((sp) => sp.instanceId === b3.instanceId), "1: BP7000のスピリットは残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VISHNAGA), "1: ヴィシュナーガがコストを支払わず召喚された")
}

console.log("=== 2. トラッシュ発動を断ればトラッシュに残り、召喚しなければトラッシュに戻る ===")
{
    // 2a: 発動を断る
    const s1 = game("bs50-049-decline", true)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    s1.phase = "attack"
    const atk1 = putSpirit(s1, "p2", COST1, 1)
    s1.players.p1.trashCards = [VISHNAGA]

    handleAction(s1, "p2", { type: "attack", instanceId: atk1.instanceId })
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1", "2a: 発動確認が出る")
    const noOpt = s1.pendingChoice!.options!.find((o) => /しない/.test(o)) ?? s1.pendingChoice!.options![1]!
    handleAction(s1, "p1", { type: "resolveChoice", option: noOpt })
    assert(s1.players.p1.trashCards.includes(VISHNAGA), "2a: 断ったのでトラッシュに残る")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === VISHNAGA), "2a: 場には出ていない")

    // 2b: 発動したがリザーブ0で召喚できない → トラッシュに戻る
    const s2 = game("bs50-049-no-summon", false)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    const atk2 = putSpirit(s2, "p2", COST1, 1)
    s2.players.p1.trashCards = [VISHNAGA]
    s2.players.p1.reserve = 0 // 召喚に置くコアがない

    handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === atk2.instanceId), "2b: BP5000以下の戻し効果は発揮した")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === VISHNAGA), "2b: 召喚できなかった")
    assert(s2.players.p1.trashCards.includes(VISHNAGA), "2b: 召喚しなかった場合はトラッシュへ戻る")
}

console.log("=== 3. Q7948: トラッシュの BS50-049 とセット済みアタック後バースト（BS15-080）が両方発動 → 宣言順に解決 ===")
{
    const s = game("bs50-049-q7948", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", COST2, 1)
    s.players.p1.trashCards = [VISHNAGA]
    s.players.p1.burst = ATK_BURST

    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    // 1つ目: トラッシュの BS50-049 の発動確認
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "3: 先にトラッシュの BS50-049 を聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(!s.players.p1.trashCards.includes(VISHNAGA), "3: 宣言時点でトラッシュから抜けている")

    // 2つ目: セットしている BS15-080 の発動確認（まだ BS50-049 は適用前なので場に出ていない）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "3: 続けてセット済みアタック後バースト（BS15-080）を聞く")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VISHNAGA), "3: BS15-080 宣言時点では BS50-049 はまだ適用前")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })

    // BS50-049 が先に解決（atk を戻し、自身を召喚）→ その後に BS15-080 が解決（自スピリットすべて BP+3000）
    for (let i = 0; i < 12 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates?.length) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option" && pc.options?.length) {
            // BS15-080 の thenPay（フラッシュ追加支払い）は断る、それ以外は受ける
            const skipPay = /支払わない|発揮しない/.test(pc.options[pc.options.length - 1]!)
            const opt = skipPay && pc.prompt?.includes("コストを支払") ? pc.options[pc.options.length - 1]! : pc.options[0]!
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else {
            break
        }
    }

    const vish = s.players.p1.field.spirits.find((sp) => sp.cardId === VISHNAGA)
    assert(vish !== undefined, "3: BS50-049 が召喚された")
    assert(s.players.p1.burst === null, "3: BS15-080 も解決された")
    // BS50-049 が先に召喚まで終えてから BS15-080 の BP+3000 が適用されるため、Lv1 BP7000 + 3000 = 10000 になる
    assert(effectiveBp(s, "p1", vish!) === 10000, `3: BS50-049 召喚後に BS15-080 の BP+3000 が乗る（bp=${effectiveBp(s, "p1", vish!)}）`)
}

console.log("=== 4. Q7947: 相手が「相手はバーストを発動できない」を発揮していれば聞かない ===")
{
    const s = game("bs50-049-q7947", true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", COST2, 1)
    putNexus(s, "p2", NO_BURST_NEXUS, 2) // Lv2
    s.players.p2.soulCore = { zone: "life" } // 【封印時】成立
    s.players.p1.trashCards = [VISHNAGA]

    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(s.pendingChoice === null, "4: バースト発動不可なのでトラッシュの BS50-049 も聞かない")
    assert(s.players.p1.trashCards.includes(VISHNAGA), "4: トラッシュに残ったまま")
}

console.log("=== 5. コスト3スピリット／アルティメットのアタックでは誘発しない ===")
{
    // 5a: コスト3スピリット
    const s1 = game("bs50-049-cost3", true)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    s1.phase = "attack"
    const atk3 = putSpirit(s1, "p2", COST3, 1)
    s1.players.p1.trashCards = [VISHNAGA]

    handleAction(s1, "p2", { type: "attack", instanceId: atk3.instanceId })
    assert(s1.pendingChoice === null, "5a: コスト3スピリットのアタックでは誘発しない")
    assert(s1.players.p1.trashCards.includes(VISHNAGA), "5a: トラッシュに残る")

    // 5b: アルティメット
    const s2 = game("bs50-049-ultimate", true)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    const atkU = putUltimate(s2, "p2", ULT, 1)
    s2.players.p1.trashCards = [VISHNAGA]

    handleAction(s2, "p2", { type: "attack", instanceId: atkU.instanceId })
    assert(s2.pendingChoice === null, "5b: アルティメットのアタックでは誘発しない")
    assert(s2.players.p1.trashCards.includes(VISHNAGA), "5b: トラッシュに残る")
}

console.log("=== 6. セット中の通常バースト条件（相手効果で相手手札増加後）は発動し、コスト2アタックでは発動しない ===")
{
    // 6a: セット中は相手コスト2アタックでは発動しない
    const s1 = game("bs50-049-set-no-atk", true)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    s1.phase = "attack"
    const atk = putSpirit(s1, "p2", COST2, 1)
    s1.players.p1.burst = VISHNAGA

    handleAction(s1, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(s1.pendingChoice === null, "6a: セット中はコスト2アタックでは発動しない")
    assert(s1.players.p1.burst === VISHNAGA, "6a: セットされたまま")

    // 6b: セット中に相手が効果でドロー → 通常バースト発動
    const s2 = game("bs50-049-set-hand-add", false)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    const oppSp = putSpirit(s2, "p2", COST1, 1)
    s2.players.p2.hand = [DRAW_MAGIC]
    s2.players.p1.burst = VISHNAGA

    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.burst === null, "6b: 相手効果による相手手札増加後にセットバーストが発動した")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "6b: BP5000以下の相手スピリットがデッキ下に戻った")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === VISHNAGA), "6b: ヴィシュナーガが召喚された")
}

console.log("=== 7. Lv2･Lv3 アタック/ブロック時: ターンに1回回復する（Lv1 は不可） ===")
{
    // 7a: Lv1 アタック時は回復しない
    const s1 = game("bs50-049-lv1-no-refresh")
    s1.phase = "attack"
    const v1 = putSpirit(s1, "p1", VISHNAGA, 1) // Lv1
    handleAction(s1, "p1", { type: "attack", instanceId: v1.instanceId })
    assert(v1.isRested === true, "7a: Lv1 アタック時は回復しない")

    // 7b: Lv2 アタック時は1回目のみ回復、2回目は回復しない
    const s2 = game("bs50-049-lv2-attack-refresh")
    s2.phase = "attack"
    const v2 = putSpirit(s2, "p1", VISHNAGA, 3) // Lv2
    handleAction(s2, "p1", { type: "attack", instanceId: v2.instanceId })
    assert(v2.isRested === false, "7b: Lv2 1回目アタック時に回復する")
    passAllFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    // 2回目アタック（同じターン中）
    handleAction(s2, "p1", { type: "attack", instanceId: v2.instanceId })
    assert(v2.isRested === true, "7b: 同じターン2回目のアタック時はターン1回のため回復しない")

    // 7c: Lv2 ブロック時に回復する（BS50-049-e2b 発火確認）
    const s3 = game("bs50-049-lv2-block-refresh")
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    s3.phase = "attack"
    const oppAtk = putSpirit(s3, "p2", COST1, 1)
    const v3 = putSpirit(s3, "p1", VISHNAGA, 3) // Lv2
    handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passAllFlash(s3)
    handleAction(s3, "p1", { type: "block", instanceId: v3.instanceId })
    assert(v3.isRested === false, "7c: Lv2 ブロック時に回復する")
}

console.log("✅ part2328: 全テスト通過")
