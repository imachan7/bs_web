// smoke パート1809（summonPrelude の疲労を相手がコスト支払いで防げるときに確認し、防がれたら軽減0で支払いを選び直す）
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
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const CROWN = "BS39-023" // 辛騎士クラウン・クレイン（緑・コスト5・アタックステップで「神速」召喚時に相手1体疲労でコスト軽減）
const SOKU = "BS38-X03" // 乙の白騎士アルパイン・ビット（緑・コスト4・軽減G3・【神速】）
const SOUL_SOKU = "BS38-RV010" // 星騎士ハーキュリーΩ（緑・コスト7・軽減G3・【ソウル神速】）
const ZETTON = "BSC24-X02" // 宇宙恐竜ゼットン（赤・コスト9・Lv2コア3・targetNegateByHandDiscard）
const DANTALION = "BS18-014" // 冥司書ダンタリアン（紫・コスト4・exhaustPreventByPay：デッキの上から1枚）
const CONDRAD = "BS39-RV019" // 大地の狩人コンドラッド（青・コスト3・Lv2コア3・targetNegateByExhaust）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CROWN).name === "辛騎士クラウン・クレイン" && getCard(CROWN).cost === 5, "BS39-023")
    assert(getCard(SOKU).name === "乙の白騎士アルパイン・ビット" && getCard(SOKU).cost === 4, "BS38-X03")
    assert(getCard(SOUL_SOKU).name === "星騎士ハーキュリーΩ" && getCard(SOUL_SOKU).cost === 7, "BS38-RV010")
    assert(getCard(ZETTON).name === "宇宙恐竜ゼットン" && getCard(ZETTON).cost === 9, "BSC24-X02")
    assert(getCard(DANTALION).name === "冥司書ダンタリアン" && getCard(DANTALION).cost === 4, "BS18-014")
    assert(getCard(CONDRAD).name === "大地の狩人コンドラッド" && getCard(CONDRAD).cost === 3, "BS39-RV019")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通る（${err ?? ""}）`)
}

console.log("=== 1. ゼットン（BSC24-X02）を選び、防がない → 軽減されて召喚 ===")
{
    const s = game("prelude-zetton-decline")
    const crown = putSpirit(s, "p1", CROWN, 1) // 緑シンボル1
    const zetton = putSpirit(s, "p2", ZETTON, 3) // Lv2・コスト9・手札1枚破棄で防げる
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU] // コスト4 - 緑1 = 3、ゼットン疲労で -9 → コスト0 + 乗せるコア1 = 1
    s.players.p1.reserve = 1
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p2.hand = [VANILLA]
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [zetton.instanceId] }],
    })
    assert(err === null, `summon 受付成功（${err ?? ""}）`)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "hand", "守る側（p2）に手札破棄の確認が出る")
    assert(zetton.isRested === false && s.players.p1.hand.length === 1 && s.players.p1.reserve === 1, "確認中は盤面・手札・コアを動かさない")

    // p2 がスキップ（防がない）→ 同じことを2回聞かずそのまま召喚完了
    const errSkip = handleAction(s, "p2", { type: "resolveChoice" })
    assert(errSkip === null, `スキップ成功（${errSkip ?? ""}）`)
    assert(s.pendingChoice === null, "2回聞かずに完了する")
    assert(zetton.isRested === true, "ゼットンが疲労した")
    assert(s.players.p2.hand.length === 1, "p2の手札は減っていない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "SOKUが軽減されて召喚された")
    assert(s.players.p1.reserve === 0, "コスト0＋乗せるコア1＝1だけ消費した")
}

console.log("=== 2. ゼットンで防ぐ → 軽減0で支払いを選び直して召喚（手札1枚減り、ゼットンは回復状態のまま） ===")
{
    const s = game("prelude-zetton-prevent-pay")
    const crown = putSpirit(s, "p1", CROWN, 1) // 緑シンボル1
    const zetton = putSpirit(s, "p2", ZETTON, 3) // Lv2・コスト9
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU] // 軽減0ならコスト3＋乗せるコア1＝4必要
    s.players.p1.reserve = 4 // 送られてきた支払いで足りる状況でも、選び直させる
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p2.hand = [VANILLA]
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [zetton.instanceId] }],
    })
    assert(err === null, `summon 受付成功（${err ?? ""}）`)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "card", "p2に手札破棄の確認が出る")

    // p2 が手札0番を破棄して防ぐ
    const errPrevent = handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(errPrevent === null, `防ぐ選択成功（${errPrevent ?? ""}）`)
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(VANILLA), "p2の手札が1枚破棄された")
    assert(zetton.isRested === false, "ゼットンは回復状態のまま")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay !== undefined, "召喚する側（p1）に新しいコストでの支払い選び直しが出る")
    assert(s.pendingChoice?.effectCostPay?.need === 3, `軽減0のコスト3を要求する（${s.pendingChoice?.effectCostPay?.need}）`)
    assert(s.pendingChoice?.optional === false, "召喚をやめる選択は出さない")

    // AI もこの選び直しに答えられること
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(aiMoves.length > 0 && aiMoves[0]!.action.type === "resolveChoice", "AI が選び直しの支払いを列挙できる")

    const errRepay = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(errRepay === null, `選び直し支払い成功（${errRepay ?? ""}）`)
    assert(s.pendingChoice === null, "召喚完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "SOKUが召喚された")
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 3, "コスト3＋乗せるコア1＝4を消費した")
    assert(zetton.isRested === false, "ゼットンは最後まで回復状態のまま")
}

console.log("=== 3. ゼットンで防がれて払えない → カードは手札に残り、自分のコアと場は変わらず、相手の破棄は戻らない ===")
{
    const s = game("prelude-zetton-prevent-unpayable")
    const crown = putSpirit(s, "p1", CROWN, 1)
    const zetton = putSpirit(s, "p2", ZETTON, 3)
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU]
    s.players.p1.reserve = 2 // 軽減0のコスト3+維持1=4に対して足りない
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p2.hand = [VANILLA]
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [zetton.instanceId] }],
    })
    assert(err === null && s.pendingChoice?.pid === "p2", "p2に確認が出る")

    const errPrevent = handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(errPrevent === null, `防ぐ選択成功（${errPrevent ?? ""}）`)
    assert(s.pendingChoice === null, "払えないので召喚しなかったことになり待ちは消える")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SOKU, "カードは手札に残る")
    assert(s.players.p1.reserve === 2 && s.players.p1.trashCores === 0, "自分のコアは変わらない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "SOKUは場に出ていない")
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(VANILLA), "相手が破棄した手札は戻らない")
    assert(zetton.isRested === false, "ゼットンは回復状態のまま")
    assert(s.log.some((l) => l.includes("召喚できなかった")), "召喚できなかったことがログに残る")
}

console.log("=== 4a. BS18-014（デッキの上から1枚破棄で疲労を防ぐ） ===")
{
    const s = game("prelude-bs18-014-prevent")
    const crown = putSpirit(s, "p1", CROWN, 1)
    const dantalion = putSpirit(s, "p2", DANTALION, 1) // 紫・コスト4・exhaustPreventByPay
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU]
    s.players.p1.reserve = 4
    s.players.p1.soulCore = { zone: "removed" }
    const deckBefore = s.players.p2.deck.length
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [dantalion.instanceId] }],
    })
    assert(err === null && s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("支払う") === true, "BS18-014の既存確認がp2に出る")

    // p2 が支払って防ぐ → デッキが1枚減り、軽減0で p1 に支払い選び直し
    const errPay = handleAction(s, "p2", { type: "resolveChoice", option: "支払う" })
    assert(errPay === null, `BS18-014支払う成功（${errPay ?? ""}）`)
    assert(s.players.p2.deck.length === deckBefore - 1, "p2のデッキが1枚減った")
    assert(dantalion.isRested === false, "ダンタリアンは回復状態のまま")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay?.need === 3, "p1に軽減0（コスト3）の支払い選び直しが出る")

    const errRepay = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(errRepay === null && s.pendingChoice === null, "選び直して召喚完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU) && s.players.p1.reserve === 0, "コスト3＋コア1で召喚された")
    assert(dantalion.isRested === false, "ダンタリアンは最後まで回復状態のまま")
}

console.log("=== 4b. BS39-RV019（自身を疲労させて防ぐ。「この効果で疲労させた」ではないので軽減0） ===")
{
    const s = game("prelude-bs39-rv019-prevent")
    const crown = putSpirit(s, "p1", CROWN, 1)
    const condrad = putSpirit(s, "p2", CONDRAD, 3) // Lv2・コスト3・targetNegateByExhaust
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU]
    s.players.p1.reserve = 4
    s.players.p1.soulCore = { zone: "removed" }
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [condrad.instanceId] }],
    })
    assert(err === null && s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("疲労させる") === true, "BS39-RV019の既存確認がp2に出る")

    // p2 が自身を疲労させて防ぐ → 疲労はしたが「この効果で疲労させた」ではないので軽減0
    const errPrevent = handleAction(s, "p2", { type: "resolveChoice", option: "疲労させる" })
    assert(errPrevent === null, `コンドラッド疲労させて防ぐ成功（${errPrevent ?? ""}）`)
    assert(condrad.isRested === true, "コンドラッドは自身の効果のコストで疲労した")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay?.need === 3, "「この効果で疲労させた」ではないので軽減0（コスト3）の選び直しが出る")

    const errRepay = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(errRepay === null && s.pendingChoice === null, "選び直して召喚完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU) && s.players.p1.reserve === 0, "軽減0のままコスト3＋コア1を消費した")
}

console.log("=== 5. 【ソウル神速】でも同じ（防がない／防ぐ） ===")
{
    // (a) 防がない
    const s1 = game("prelude-soulsoku-decline")
    const crown1 = putSpirit(s1, "p1", CROWN, 1)
    const zetton1 = putSpirit(s1, "p2", ZETTON, 3)
    const atk1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [SOUL_SOKU]
    s1.players.p1.reserve = 2 // 通常1 + ソウルコア1
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.players.p2.hand = [VANILLA]
    startAttackFlash(s1, "p2", atk1.instanceId)

    const err1 = handleAction(s1, "p1", {
        type: "summon",
        mode: { kind: "soulSoku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown1.instanceId, instanceIds: [zetton1.instanceId] }],
    })
    assert(err1 === null && s1.pendingChoice?.pid === "p2", "【ソウル神速】でも守る側へ確認が出る")
    const err1Skip = handleAction(s1, "p2", { type: "resolveChoice" })
    assert(err1Skip === null && s1.pendingChoice === null, "防がないならそのまま召喚完了")
    assert(zetton1.isRested === true && s1.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_SOKU), "ゼットンが疲労して【ソウル神速】召喚完了")
    assert((s1.players.p1.soulCore?.zone as string) === "trash", "ソウルコアはトラッシュへ")

    // (b) 防ぐ → 支払いを選び直して召喚完了
    const s2 = game("prelude-soulsoku-prevent")
    const crown2 = putSpirit(s2, "p1", CROWN, 1)
    const zetton2 = putSpirit(s2, "p2", ZETTON, 3)
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SOUL_SOKU]
    s2.players.p1.reserve = 2 // 通常1 + ソウルコア1
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p2.hand = [VANILLA]
    startAttackFlash(s2, "p2", atk2.instanceId)

    const err2 = handleAction(s2, "p1", {
        type: "summon",
        mode: { kind: "soulSoku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown2.instanceId, instanceIds: [zetton2.instanceId] }],
    })
    assert(err2 === null && s2.pendingChoice?.pid === "p2", "【ソウル神速】でp2に確認が出る")
    const err2Prevent = handleAction(s2, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(err2Prevent === null, `防ぐ成功（${err2Prevent ?? ""}）`)
    assert(zetton2.isRested === false && s2.players.p2.hand.length === 0, "p2が手札破棄して防いだ")
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.effectCostPay?.requireSoulCore === true, "p1に【ソウル神速】の支払い選び直しが出る")
    const err2Repay = handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(err2Repay === null && s2.pendingChoice === null, "選び直して【ソウル神速】召喚完了")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_SOKU), "ハーキュリーΩが召喚された")
    assert((s2.players.p1.soulCore?.zone as string) === "trash", "ソウルコアがトラッシュへ置かれた")
}

console.log("=== 6. 守る側が払えないとき（手札0枚）は聞かない ===")
{
    const s = game("prelude-zetton-no-hand")
    const crown = putSpirit(s, "p1", CROWN, 1)
    const zetton = putSpirit(s, "p2", ZETTON, 3)
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU]
    s.players.p1.reserve = 1
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p2.hand = [] // 手札0枚 → 払えない
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown.instanceId, instanceIds: [zetton.instanceId] }],
    })
    assert(err === null && s.pendingChoice === null, "手札0枚なら聞かずにそのまま召喚完了")
    assert(zetton.isRested === true && s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "ゼットンが疲労してSOKUが召喚された")
}

console.log("=== 7. summonPrelude が2つあるときも防げる対象ごとに順に聞いてから支払いへ進む ===")
{
    const s = game("prelude-two-crowns")
    const crown1 = putSpirit(s, "p1", CROWN, 1)
    const crown2 = putSpirit(s, "p1", CROWN, 1) // 緑シンボル合計2 → SOKU(コスト4)の軽減後コストは2
    const zetton = putSpirit(s, "p2", ZETTON, 3) // 防ぐ
    const dantalion = putSpirit(s, "p2", DANTALION, 1) // 防がない
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SOKU]
    s.players.p1.reserve = 1 // ゼットンを防がれてもダンタリアン(コスト4)で -4 → コスト0 + コア1 = 1 で払える
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p2.hand = [VANILLA]
    startAttackFlash(s, "p2", atk.instanceId)

    const err = handleAction(s, "p1", {
        type: "summon",
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [
            { effectId: "BS39-023-e1", sourceInstanceId: crown1.instanceId, instanceIds: [zetton.instanceId] },
            { effectId: "BS39-023-e1", sourceInstanceId: crown2.instanceId, instanceIds: [dantalion.instanceId] },
        ],
    })
    assert(err === null && s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "card", "1体目（ゼットン）の確認が出る")
    const err1 = handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(err1 === null && s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("支払う") === true, "続けて2体目（ダンタリアン）の確認が出る")
    const err2 = handleAction(s, "p2", { type: "resolveChoice", option: "支払わない" })
    assert(err2 === null && s.pendingChoice?.pid === "p1" && s.pendingChoice.effectCostPay?.need === 0, "両方聞き終えてから支払い選び直し（残ったダンタリアン分でコスト0）")
    const err3 = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(err3 === null && s.pendingChoice === null, "召喚完了")
    assert(zetton.isRested === false && dantalion.isRested === true, "防いだゼットンは回復のまま、防がなかったダンタリアンは疲労")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SOKU) && s.players.p1.reserve === 0, "SOKUが召喚された")
}

console.log("=== 8. 手元からの召喚でも同じ（①防がない ②防いで払える ③防いで払えない。どれもコアの総数が変わらない） ===")
{
    const totalCores = (s: GameState, pid: PlayerId): number => {
        const p = s.players[pid]
        const fieldCores =
            p.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) +
            p.field.nexuses.reduce((sum, nx) => sum + nx.cores, 0)
        return p.reserve + p.trashCores + p.life + fieldCores
    }

    // (a) 防がない
    const s1 = game("prelude-tegamoto-decline")
    const crown1 = putSpirit(s1, "p1", CROWN, 1)
    const zetton1 = putSpirit(s1, "p2", ZETTON, 3)
    const atk1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = []
    s1.players.p1.tegamoto = [SOKU]
    s1.players.p1.reserve = 1
    s1.players.p1.soulCore = { zone: "removed" }
    s1.players.p2.hand = [VANILLA]
    const cores1Before = totalCores(s1, "p1")
    startAttackFlash(s1, "p2", atk1.instanceId)

    const err1 = handleAction(s1, "p1", {
        type: "summon",
        fromTegamoto: true,
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown1.instanceId, instanceIds: [zetton1.instanceId] }],
    })
    assert(err1 === null && s1.pendingChoice?.pid === "p2", "手元召喚でも守る側（p2）に確認が出る")
    assert(s1.players.p1.tegamoto.length === 1 && s1.players.p1.hand.length === 0, "確認中は手元から動かさず手札にも増えない")
    const err1Skip = handleAction(s1, "p2", { type: "resolveChoice" })
    assert(err1Skip === null && s1.pendingChoice === null, "手元召喚：防がないで完了")
    assert(zetton1.isRested === true, "ゼットンが疲労した")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "手元から軽減されて召喚された")
    assert(s1.players.p1.tegamoto.length === 0 && s1.players.p1.hand.length === 0, "手元から抜かれ手札は0枚のまま")
    assert(totalCores(s1, "p1") === cores1Before, "防がない：コアの総数が変わらない")

    // (b) 防いで払える
    const s2 = game("prelude-tegamoto-prevent-pay")
    const crown2 = putSpirit(s2, "p1", CROWN, 1)
    const zetton2 = putSpirit(s2, "p2", ZETTON, 3)
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = []
    s2.players.p1.tegamoto = [SOKU]
    s2.players.p1.reserve = 4
    s2.players.p1.soulCore = { zone: "removed" }
    s2.players.p2.hand = [VANILLA]
    const cores2Before = totalCores(s2, "p1")
    startAttackFlash(s2, "p2", atk2.instanceId)

    const err2 = handleAction(s2, "p1", {
        type: "summon",
        fromTegamoto: true,
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown2.instanceId, instanceIds: [zetton2.instanceId] }],
    })
    assert(err2 === null && s2.pendingChoice?.pid === "p2", "手元召喚：p2に確認が出る")
    const err2Prevent = handleAction(s2, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(err2Prevent === null && s2.pendingChoice?.pid === "p1" && s2.pendingChoice.effectCostPay?.need === 3, "手元召喚：防がれたら軽減0（コスト3）の選び直しが出る")
    assert(s2.players.p1.tegamoto.length === 1 && s2.players.p1.hand.length === 0, "選び直し待ち中も手元に残り手札は0枚")
    const err2Repay = handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(err2Repay === null && s2.pendingChoice === null, "手元召喚：選び直して完了")
    assert(zetton2.isRested === false && s2.players.p2.hand.length === 0, "ゼットンは回復のまま、p2手札が1枚減った")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "手元から召喚された")
    assert(s2.players.p1.tegamoto.length === 0 && s2.players.p1.hand.length === 0, "手元から抜かれ手札は0枚のまま")
    assert(s2.players.p1.reserve === 0 && s2.players.p1.trashCores === 3, "コスト3＋コア1＝4を消費した")
    assert(totalCores(s2, "p1") === cores2Before, "防いで払える：コアの総数が変わらない")

    // (c) 防いで払えない
    const s3 = game("prelude-tegamoto-prevent-unpayable")
    const crown3 = putSpirit(s3, "p1", CROWN, 1)
    const zetton3 = putSpirit(s3, "p2", ZETTON, 3)
    const atk3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = []
    s3.players.p1.tegamoto = [SOKU]
    s3.players.p1.reserve = 2
    s3.players.p1.soulCore = { zone: "removed" }
    s3.players.p2.hand = [VANILLA]
    const cores3Before = totalCores(s3, "p1")
    startAttackFlash(s3, "p2", atk3.instanceId)

    const err3 = handleAction(s3, "p1", {
        type: "summon",
        fromTegamoto: true,
        mode: { kind: "soku" },
        handIndex: 0,
        preludeTargets: [{ effectId: "BS39-023-e1", sourceInstanceId: crown3.instanceId, instanceIds: [zetton3.instanceId] }],
    })
    assert(err3 === null && s3.pendingChoice?.pid === "p2", "手元召喚（払えない）：p2に確認が出る")
    const err3Prevent = handleAction(s3, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(err3Prevent === null && s3.pendingChoice === null, "手元召喚：払えないので待ちは消えて中止")
    assert(s3.players.p1.tegamoto.length === 1 && s3.players.p1.tegamoto[0] === SOKU, "カードは手元に残る")
    assert(s3.players.p1.hand.length === 0, "手札に増えない")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === SOKU), "SOKUは場に出ていない")
    assert(s3.players.p1.reserve === 2 && s3.players.p1.trashCores === 0, "自分のコアは変わらない")
    assert(s3.players.p2.hand.length === 0 && s3.players.p2.trashCards.includes(VANILLA), "相手が破棄した手札は戻らない")
    assert(zetton3.isRested === false, "ゼットンは回復状態のまま")
    assert(totalCores(s3, "p1") === cores3Before, "防いで払えない：コアの総数が変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part1809）")
