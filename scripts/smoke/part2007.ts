// smoke パート2007（BS47 u01：14枚。docs/design/BS47_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KODO5 = "BS10-X06" // 天蠍神騎スコル・スピア（光導・コスト5）
const KOJU4 = "BS31-006" // ホムラチーター（皇獣・コスト4）
const JUKI4 = "BS33-015" // 鬼馬武者クガイ（呪鬼・コスト4）
const KAIWA = "BS44-024" // 死蠍王メネスコルピオ（界渡・コスト6）
const PURPLE = "BS29-009" // 堕天騎士マモン（紫スピリット）
const BURSTCARD = "BS32-023" // 異牙忍ジャガン（バースト持ち）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS47-004").name === "サンダー・Z・オカピ", "BS47-004確認")
    assert(getCard("BS47-008").family.includes("光導") && getCard("BS47-008").cost === 6, "BS47-008確認")
    assert(getCard("BS47-011").name === "雷獣皇サンダー・Z・ライガー", "BS47-011確認")
    assert(getCard("BS47-016").name.includes("ディキ・ディキ"), "BS47-016確認")
    assert(getCard("BS47-024").name === "魔界騎士デスモディオス", "BS47-024確認")
    assert(getCard("BS47-087").braveKind === "imajin" && getCard("BS47-088").braveKind === "imajin" && getCard("BS47-090").braveKind === "imajin", "異魔神3枚確認")
    assert(getCard("BS47-RV002").type === "magic" && getCard("BS47-RV004").type === "magic", "マジック2枚確認")
    assert(getCard("BS47-027").family.includes("光導") && getCard("BS47-031").family.includes("光導"), "光導2枚確認")
    assert(getCard("BS47-049").name === "聖刻兵コマンダー・ネジェム", "BS47-049確認")
    assert(getCard("BS47-053").name === "ウェネト", "BS47-053確認")
    assert(getCard(KODO5).family.includes("光導") && getCard(KODO5).cost === 5, "KODO5確認")
    assert(getCard(KOJU4).family.includes("皇獣") && getCard(KOJU4).cost === 4, "KOJU4確認")
    assert(getCard(JUKI4).family.includes("呪鬼") && getCard(JUKI4).cost === 4, "JUKI4確認")
    assert(getCard(KAIWA).family.includes("界渡"), "KAIWA確認")
    assert(getCard(PURPLE).colors.includes("purple") && getCard(PURPLE).type === "spirit", "PURPLE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].tegamoto = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackFlash(s: GameState, pid: PlayerId, atk: CardInstance): void {
    s.turnPlayer = pid
    s.phase = "attack"
    assert(handleAction(s, pid, { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    const other: PlayerId = pid === "p1" ? "p2" : "p1"
    assert(handleAction(s, other, { type: "pass" }) === null, "相手パスで攻撃側フラッシュへ")
}

console.log("=== 1. BS47-004: ネクサス耐性・コア下限4・トラッシュ凍結 ===")
{
    const s = game("u01-004")
    const me = put(s, "p1", "BS47-004", 5)
    // 相手の効果でコアを取り除いても4個より少なくならない
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 3 })
    assert(me.cores === 4, `相手効果ではコア4個が下限: ${me.cores}`)
    // 自分の効果では下回れる
    resolveAction(s, "p1", me, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 3 })
    assert(me.cores === 1, `自分の効果では3個以下にできる: ${me.cores}`)
    // Lv2でトラッシュ凍結：相手トラッシュのカードを手札に戻せない
    me.cores = 2
    s.players.p2.trashCards = [RED]
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.hand.length === 0, "Lv2: トラッシュのカードは効果を受けない")
    me.cores = 1
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p2.hand.length === 1, "Lv1: 凍結は出ない")
}

console.log("=== 2. BS47-008: 煌臨・軽減全色・煌臨時トラッシュコア・フラッシュ起動 ===")
{
    const s = game("u01-008")
    const host = put(s, "p1", KODO5, 3)
    const atk = put(s, "p1", RED, 1)
    s.players.p1.trashCores = 2
    s.players.p1.hand = ["BS47-008"]
    attackFlash(s, "p1", atk)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "光導コスト5へ煌臨")
    assert(host.cardId === "BS47-008", "煌臨先が008になる")
    assert(host.cores === 3 + 2 + 1, `煌臨時: トラッシュコア全部（ソウルコア含む）が乗る: ${host.cores}`)
    assert(s.players.p1.trashCores === 0, "トラッシュコアは空になる")
    // フラッシュ起動：光導（自分自身）のコア2個をトラッシュに置いてBP10000以下を破壊
    const enemy = put(s, "p2", RED, 1)
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS47-008-e4" }) === null, "フラッシュ起動が通る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "BP10000以下の相手を破壊")
    // 軽減全色：青シンボルのみでも軽減できる（effectiveCostで確認）
    const s2 = game("u01-008-red")
    put(s2, "p1", "BS47-053", 1) // 黄シンボル
    const cost = effectiveCost(s2, "p1", getCard("BS47-008"))
    assert(cost === 5, `軽減シンボルは黄としても扱える: cost=${cost}`)
}

console.log("=== 3. BS47-011: ライフ減少バースト＋アタック時回復（ターン1回） ===")
{
    const s = game("u01-011")
    const big = put(s, "p2", "BS47-024", 1) // BP7000
    const atk = put(s, "p2", RED, 1)
    placeBurst(s, "p1", "BS47-011")
    s.players.p1.hand = [BURSTCARD]
    attackFlash(s, "p2", atk)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフを受ける")
    // バースト発動の確認が出る場合は発動を選ぶ
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BP7000以上の相手を破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS47-011"), "バーストから召喚される")
    // アタック時回復
    const s2 = game("u01-011-atk")
    const me = put(s2, "p1", "BS47-011", 3)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック宣言")
    assert(me.isRested === false, "アタック時に回復する")
}

console.log("=== 4. BS47-016: 召喚/破壊時の二択（対話で両枝） ===")
{
    const s = game("u01-016", true)
    const me = put(s, "p1", "BS47-016", 1)
    const enemy = put(s, "p2", RED, 3)
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.pendingChoice !== null, "召喚時に選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    const opt = s.pendingChoice?.options?.find((o) => o.includes("ドール"))
    assert(opt !== undefined, "コア除去の枝が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" }) === null, "コア除去の枝を選ぶ")
    // 対象選択が残れば答える
    if (s.pendingChoice) handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId })
    assert(enemy.cores === 2, `ドール1体につきコア1個をリザーブへ: ${enemy.cores}`)
    const s2 = game("u01-016-draw", true)
    const me2 = put(s2, "p1", "BS47-016", 1)
    fireTrigger(s2, "p1", me2, "onDestroy")
    handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" })
    const opt2 = s2.pendingChoice?.options?.find((o) => o.includes("ドロー"))
    assert(opt2 !== undefined, "破壊時にドローの枝が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: opt2 ?? "" }) === null, "ドローの枝を選ぶ")
    assert(s2.players.p1.hand.length === 1, "1枚ドローする")
}

console.log("=== 5. BS47-024: 条件つきバースト＋アタック時コアをボイドへ ===")
{
    const s = game("u01-024")
    const enemy = put(s, "p2", RED, 3)
    const atk = put(s, "p2", RED, 1)
    s.players.p1.trashCards = Array.from({ length: 5 }, () => PURPLE)
    s.players.p2.hand = Array.from({ length: 5 }, () => RED)
    placeBurst(s, "p1", "BS47-024")
    attackFlash(s, "p2", atk)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフを受ける")
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    assert(enemy.cores === 1, `相手全員のコア2個ずつをリザーブへ: ${enemy.cores}`)
    assert(s.players.p2.hand.length === 4, "相手手札5枚以上なら1枚破棄")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS47-024"), "バーストから召喚")
    // 条件不足では発揮しない
    const s2 = game("u01-024-ng")
    const enemy2 = put(s2, "p2", RED, 3)
    const atk2 = put(s2, "p2", RED, 1)
    s2.players.p1.trashCards = Array.from({ length: 4 }, () => PURPLE)
    placeBurst(s2, "p1", "BS47-024")
    attackFlash(s2, "p2", atk2)
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "takeLife" })
    if (s2.pendingChoice) {
        const opt = s2.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s2, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    assert(enemy2.cores === 3 && !s2.players.p1.field.spirits.some((x) => x.cardId === "BS47-024"), "紫4枚以下では一切発揮しない")
    // アタック時
    const s3 = game("u01-024-atk")
    const me3 = put(s3, "p1", "BS47-024", 3)
    const enemy3 = put(s3, "p2", RED, 3)
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "アタック宣言")
    assert(enemy3.cores === 2, "アタック時にコア1個をボイドへ")
}

console.log("=== 6. BS47-087: 左右合体・指定アタック・皇獣両側BP+10000 ===")
{
    const s = game("u01-087")
    const left = put(s, "p1", KOJU4, 1)
    const right = put(s, "p1", KOJU4, 1)
    const brave = createInstance("BS47-087", s.turn, 0)
    attachBrave(s, "p1", left, brave, { slot: "left" })
    attachBrave(s, "p1", right, brave, { slot: "right" })
    const enemy = put(s, "p2", RED, 1)
    enemy.isRested = true
    s.phase = "attack"
    const bpBefore = effectiveBp(s, "p1", left)
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId, targetSpiritInstanceId: enemy.instanceId }) === null, "疲労状態の相手を指定してアタックできる")
    assert(effectiveBp(s, "p1", left) === bpBefore + 10000, `左右皇獣でアタック中BP+10000: ${bpBefore} -> ${effectiveBp(s, "p1", left)}`)
}

console.log("=== 7. BS47-088: 召喚時ドロー・呪鬼合体条件 ===")
{
    const s = game("u01-088")
    s.players.p1.hand = ["BS47-088"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(s.players.p1.hand.length === 1, "召喚時に1枚ドロー（手札は召喚分と相殺）")
    const host = put(s, "p1", JUKI4, 1)
    const brave = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-088")
    assert(brave !== undefined, "場にいる")
    if (brave) {
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "呪鬼コスト4へ合体できる")
    }
}

console.log("=== 8. BS47-RV002: バースト召喚＋フラッシュ（界渡で+1） ===")
{
    const s = game("u01-rv002")
    const enemy = put(s, "p2", RED, 3)
    put(s, "p1", KAIWA, 1)
    const atk = put(s, "p2", RED, 1)
    s.players.p1.trashCards = [RED]
    placeBurst(s, "p1", "BS47-RV002")
    attackFlash(s, "p2", atk)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    // 召喚するかの選択・thenPayの選択が残ることがあるので答え続ける
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const opts = s.pendingChoice.options ?? []
        const yes = opts.find((o) => o.includes("召喚") || o.includes("発揮") || o.includes("支払"))
        if (yes) handleAction(s, "p1", { type: "resolveChoice", option: yes })
        else if (s.pendingChoice.kind === "card") handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
        else if (s.pendingChoice.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId })
        else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RED), "トラッシュからコスト6以下を無償召喚")
    assert(enemy.cores === 1, `フラッシュ: 界渡1体でコア2個をリザーブへ: ${enemy.cores}`)
}

console.log("=== 9. BS47-027: 召喚時コア配置・光導コア下限2 ===")
{
    const s = game("u01-027")
    const ally = put(s, "p1", KODO5, 1)
    s.players.p1.hand = ["BS47-027"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-027")
    assert(me !== undefined && me.cores === 2, `召喚時に自身へコア1個: ${me?.cores}`)
    assert(ally.cores === 2, `他の光導にもコア1個: ${ally.cores}`)
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 3 })
    assert(ally.cores === 2 && me !== undefined && me.cores === 2, "光導は相手効果で2個より少なくならない")
}

console.log("=== 10. BS47-031: 消滅/破壊バースト重疲労・光導アタック中バースト封じ ===")
{
    const s = game("u01-031")
    const victim = put(s, "p1", RED, 1)
    const e1 = put(s, "p2", RED, 1)
    const e2 = put(s, "p2", RED, 1)
    placeBurst(s, "p1", "BS47-031")
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    assert(e1.isRested && e2.isRested, "相手2体を重疲労させる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS47-031"), "バーストから召喚")
    // Lv2で光導アタック中は相手バースト発動不可
    const s2 = game("u01-031-lock")
    const me2 = put(s2, "p1", "BS47-031", 3)
    placeBurst(s2, "p2", "BS47-011")
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "光導アタック宣言")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.burst !== null, "ライフ減少後も相手バーストは発動できない")
}

console.log("=== 10b. BS47-031: 軽減シンボル全色（手札から召喚） ===")
{
    const s = game("u01-031-summon")
    put(s, "p1", RED, 1) // 赤シンボルで神軽減1つ分
    s.players.p1.hand = ["BS47-031"]
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(reserveBefore - s.players.p1.reserve === 4, `コスト4-軽減1+維持1=4支払う: ${reserveBefore - s.players.p1.reserve}`)
}

console.log("=== 11. BS47-049: BP合計デッキ下戻し＋コア・シンボル追加欄 ===")
{
    const s = game("u01-049", true)
    const me = put(s, "p1", "BS47-049", 2)
    const e1 = put(s, "p2", RED, 1)
    const e2 = put(s, "p2", RED, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック宣言")
    // 予算選択に対話で答える
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const cand = s.pendingChoice.candidates?.[0]
        if (s.pendingChoice.kind === "target" && cand) handleAction(s, "p1", { type: "resolveChoice", instanceId: cand })
        else if (s.pendingChoice.options?.length) handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] ?? "" })
        else handleAction(s, "p1", { type: "resolveChoice" })
    }
    assert(s.players.p2.field.spirits.length === 0, "BP合計10000までデッキの下へ戻す")
    assert(me.cores === 4, `戻した2体ぶんコア2個: ${me.cores}`)
}

console.log("=== 12. BS47-090: アクセルでデッキ上3枚振り分け→手元・合体中ネクサス耐性 ===")
{
    const s = game("u01-090", true)
    const atk = put(s, "p1", RED, 1)
    put(s, "p1", "BS47-049", 1) // 白シンボル
    s.players.p1.hand = ["BS47-090"]
    s.players.p1.deck = [RED, PURPLE, KAIWA, RED, RED]
    attackFlash(s, "p1", atk)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-090-e1" }) === null, "アクセル使用")
    // 下に置く1枚を選んでから、残りは上に戻す（スキップで確定）
    assert(s.pendingChoice?.kind === "card", "デッキ上3枚の振り分け選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        if (s.pendingChoice.orderPick) handleAction(s, "p1", { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
        else handleAction(s, "p1", { type: "resolveChoice" })
    }
    assert(s.players.p1.tegamoto.includes("BS47-090"), "効果発揮後、手元に置く")
    assert(s.players.p1.deck.length === 5, "デッキ枚数は変わらない")
    // 合体中ネクサス耐性
    const s2 = game("u01-090-imm")
    const host = put(s2, "p1", KOJU4, 1)
    const brave = createInstance("BS47-090", s2.turn, 0)
    attachBrave(s2, "p1", host, brave, { slot: "left" })
    const nx = createInstance("BS08-061", s2.turn, 1)
    s2.players.p2.field.nexuses.push(nx)
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", nx, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "合体中は相手ネクサスの効果を受けない")
}

console.log("=== 13. BS47-RV004: バーストでデッキ上へ＋フラッシュでライフを減らした相手を破壊 ===")
{
    const s = game("u01-rv004")
    const enemy = put(s, "p2", RED, 1)
    const atk = put(s, "p2", RED, 1)
    placeBurst(s, "p1", "BS47-RV004")
    attackFlash(s, "p2", atk)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動"))
        if (opt) handleAction(s, "p1", { type: "resolveChoice", option: opt ?? "" })
    }
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const opts = s.pendingChoice.options ?? []
        const yes = opts.find((o) => o.includes("発揮") || o.includes("支払"))
        if (yes) handleAction(s, "p1", { type: "resolveChoice", option: yes })
        else if (s.pendingChoice.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId })
        else break
    }
    assert(s.players.p2.deck[0] === RED && !s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "相手1体をデッキの上に戻す")
    // フラッシュ単体使用：このバトルの間ライフを減らした相手を破壊
    const s2 = game("u01-rv004-flash")
    const atk2 = put(s2, "p2", RED, 1)
    s2.players.p1.hand = ["BS47-RV004"]
    put(s2, "p1", "BS47-049", 1) // 白シンボル
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "相手アタック宣言")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p1", { type: "takeLife" })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === atk2.instanceId), "ライフを減らした相手を破壊する")
}

console.log("=== 14. BS47-053: 相手効果で場を離れるときドロー（バトルでは出ない） ===")
{
    const s = game("u01-053")
    const me = put(s, "p1", "BS47-053", 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === 1, "相手効果で破壊されたとき1ドロー")
    const s2 = game("u01-053-battle")
    const me2 = put(s2, "p1", "BS47-053", 1)
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { bpCompare: true, sourcePid: "p2" })
    assert(s2.players.p1.hand.length === 0, "バトルのBP比較では出ない")
    const s3 = game("u01-053-return")
    const me3 = put(s3, "p1", "BS47-053", 1)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s3.players.p1.hand.length === 2, "相手効果で手札に戻るときも1ドロー（戻った分＋ドロー）")
    void me3
}

console.log("すべてのチェックに合格しました 🎉（part2007）")
