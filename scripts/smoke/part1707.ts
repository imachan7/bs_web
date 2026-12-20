// smoke パート1707（BS38 u07：F13 ownSetBurstAlsoOn 拡張［BS38-CP06］・F14 costMod ownTegamotoCards［BS38-037］・BS38-072 ドリームリベンジ）
import {
    assert,
    createGame,
    createInstance,
    destroyNexus,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { applyDeclaredBursts, fireEventBursts } from "../../server/src/logic/keywords/burst"

const CP06 = "BS38-CP06" // アバランシュ・バイソン-フォートレスモード-（白・ネクサス・コスト5）
const BISON = "BS38-X04" // 丑の十二神皇アバランシュ・バイソン（白・スピリット・コスト8・ライフ減少後バースト［ライフ3以下召喚］）
const BRUNHILD = "BS38-031" // 紅炎の戦姫ブリュンヒルデ（白・スピリット・コスト8・ライフ減少後Sバースト）
const UHAND_WHITE = "BS38-054" // 鋼極天バッファキャノン（白・アルティメット・Uハンド赤/白）
const KANDAMADAN = "BS38-037" // 庚の金猿カンダマダン（黄・スピリット・コスト4）
const HANUMAN = "BS37-X05" // 申の十二神皇ハヌマーリン（黄・スピリット・コスト6）
const DREAM = "BS38-072" // ドリームリベンジ（白・マジック・コスト4）
const RED_BURST = "BS14-010" // 皇牙獣キンタローグ・ベアー（赤・スピリット・相手召喚時後バースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP06).name === "アバランシュ・バイソン-フォートレスモード-" && getCard(CP06).type === "nexus", "CP06確認")
    assert(getCard(BISON).name === "丑の十二神皇アバランシュ・バイソン" && getCard(BISON).type === "spirit" && getCard(BISON).colors.includes("white"), "BISON確認")
    assert(getCard(BRUNHILD).name === "紅炎の戦姫ブリュンヒルデ" && getCard(BRUNHILD).type === "spirit" && getCard(BRUNHILD).colors.includes("white"), "BRUNHILD確認")
    assert(getCard(UHAND_WHITE).name === "鋼極天バッファキャノン" && getCard(UHAND_WHITE).type === "ultimate", "UHAND_WHITE確認")
    assert(getCard(KANDAMADAN).name === "庚の金猿カンダマダン" && getCard(KANDAMADAN).type === "spirit", "KANDAMADAN確認")
    assert(getCard(HANUMAN).name === "申の十二神皇ハヌマーリン" && getCard(HANUMAN).cost === 6, "HANUMAN確認")
    assert(getCard(DREAM).name === "ドリームリベンジ" && getCard(DREAM).type === "magic", "DREAM確認")
    assert(getCard(RED_BURST).name === "皇牙獣キンタローグ・ベアー" && getCard(RED_BURST).colors.includes("red"), "RED_BURST確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function acceptConfirm(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(handleAction(s, pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) }) === null, `${pid}の確認受諾が成功`)
}

console.log("=== 1. F13（動く・対話あり）：相手アタック後に白バースト［アバランシュ・バイソン］をライフ4でもライフ3扱いで発動・召喚 ===")
{
    const s = game("f13-bison-ok", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.life = 4
    putNexus(s, "p1", CP06, 0)
    placeBurst(s, "p1", BISON)
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2のアタック宣言が成功")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.burstActivate?.cardId === BISON, "相手アタック後にアバランシュ・バイソンのバースト発動確認が出る")
    acceptConfirm(s, "p1")
    // 維持コア選択（1個）が出たら受諾
    if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") acceptConfirm(s, "p1")
    // 召喚時効果やソウルコア移動の確認が残っていればスキップ/受諾
    if (s.pendingChoice?.pid === "p1") handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.burst === null, "バーストが消費された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BISON), "ライフ4でもライフ3として召喚された")
}

console.log("=== 2. F13（動く）：相手アルティメットのアタック後にも別名の白バーストが発動 ===")
{
    const s = game("f13-ult-attack", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    putNexus(s, "p1", CP06, 0)
    placeBurst(s, "p1", BRUNHILD)
    const oppUlt = putUltimate(s, "p2", UHAND_WHITE, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "相手アルティメットのアタック宣言が成功")
    assert(s.players.p1.burst === null, "相手アルティメットのアタック後にも白バーストが発動した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BRUNHILD), "紅炎の戦姫ブリュンヒルデが召喚された")
}

console.log("=== 3. F13（動かない）：赤のセット中バースト・手札のUハンド（Q22773）・自分のアタックステップでは発動しない ===")
{
    // (a) 白以外のセット中バースト
    const s1 = game("f13-red-ng", false)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    putNexus(s1, "p1", CP06, 0)
    placeBurst(s1, "p1", RED_BURST)
    const a1 = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p2", { type: "attack", instanceId: a1.instanceId }) === null, "アタック宣言が成功")
    assert(s1.players.p1.burst === RED_BURST, "赤のバーストにはCP06の効果が効かず未発動")

    // (b) 手札の白バースト（Uハンドあり：Q22773）
    const s2 = game("f13-uhand-ng", false)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    putNexus(s2, "p1", CP06, 0)
    putUltimate(s2, "p1", UHAND_WHITE, 3) // Lv4 で Uハンド：赤/白 有効
    s2.players.p1.hand = [BRUNHILD]
    const a2 = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: a2.instanceId }) === null, "アタック宣言が成功")
    assert(s2.players.p1.hand.includes(BRUNHILD), "Uハンドで手札の白バーストには効かない（Q22773）")
}

console.log("=== 4. F13（動かない・Q22774）：宣言後・解決前にCP06が破壊されたら発動できずセット状態に戻る ===")
{
    const s = game("f13-recheck-ng", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.life = 4
    const cp06 = putNexus(s, "p1", CP06, 0)
    placeBurst(s, "p1", BISON)
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    // 宣言だけを行い（まだ applyDeclaredBursts を呼ばない）、解決前に CP06 を破壊する
    fireEventBursts(s, [{ pid: "p1", event: "anySpiritAttacked", subject: { pid: "p2", cardId: attacker.cardId }, colors: ["red"], targetInstanceId: attacker.instanceId }])
    assert((s.declaredBursts ?? []).length === 1, "バースト発動が宣言済み")
    assert(s.players.p1.burstRevealedCardId === BISON, "宣言時点で公開されている")
    destroyNexus(s, "p1", cp06.instanceId)
    applyDeclaredBursts(s, true)
    assert(s.players.p1.burst === BISON, "トラッシュに送られずセット状態に戻った（Q22774）")
    assert(s.players.p1.burstRevealedCardId === undefined, "非公開のセット状態に戻った")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BISON), "召喚されていない")
    assert(!s.players.p1.trashCards.includes(BISON), "トラッシュにも置かれていない")
}

console.log("=== 5. F13（動かない・Q22775）：Lv2破棄時発動ではライフ3みなしが効かずライフ4では召喚不可 ===")
{
    const s = game("f13-discard-ng", false)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.life = 4
    putNexus(s, "p1", CP06, 1) // Lv2
    placeBurst(s, "p1", BISON)
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent" })
    applyDeclaredBursts(s, true)
    assert(s.players.p1.burst === null, "バーストは破棄されて発動を試みた")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BISON), "ライフ4なので召喚できない（Q22775）")
    assert(s.players.p1.trashCards.includes(BISON), "不発でトラッシュに置かれた")
}

console.log("=== 6. F14（動く・動かない）：BS38-037 庚の金猿カンダマダン（costMod ownTegamotoCards） ===")
{
    const s = game("f14-tegamoto", false)
    putSpirit(s, "p1", KANDAMADAN, 1) // 黄シンボル1（青としても扱うが軽減は1つ）
    const hanuman = getCard(HANUMAN) // コスト6（黄3青1軽減）
    const other = getCard(KANDAMADAN) // 別名（コスト4、黄2青2軽減）

    // 動かない：手元0枚ならコスト-0（6 - 1軽減 = 5）
    assert(effectiveCost(s, "p1", hanuman, false, [], false, true) === 5, "手元0枚ではコスト軽減されない（6 - 1 = 5）")

    // 動く：手元に3枚あればコスト-3（6 - 3 - 1軽減 = 2）
    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA]
    assert(effectiveCost(s, "p1", hanuman, false, [], false, true) === 2, "手元3枚でハヌマーリンのコストが-3される（6 - 3 - 1 = 2）")

    // 動かない：別名スピリットには適用されない（4 - 1軽減 = 3）
    assert(effectiveCost(s, "p1", other, false, [], false, true) === 3, "別名スピリットには適用されない（4 - 1 = 3）")

    // 動かない：手札以外からの召喚には適用されない（fromHandOnly）
    assert(effectiveCost(s, "p1", hanuman, false, [], false, false) === 5, "手札以外からの召喚には適用されない")
}

console.log("=== 7. BS38-072 ドリームリベンジ：回復したスピリットがBP比べで勝つと相手2体手札戻し（元から回復済みには不発） ===")
{
    const s = game("dream-ok", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const blocker = putSpirit(s, "p1", BISON, 1) // BP10000
    blocker.isRested = true
    const att = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    const dreamE1 = getCard(DREAM).effects[0]
    const dreamAction = dreamE1?.kind === "magic" ? dreamE1.action : { type: "noop" as const }
    resolveAction(s, "p1", null, dreamAction, undefined, ["white"], "magic", undefined, undefined, DREAM)
    assert(!blocker.isRested, "疲労していたスピリットが回復した")
    assert(s.players.p1.turnVirtualInstances.some((v) => v.cardId === DREAM && v.lentChoiceInstanceId === blocker.instanceId), "回復したスピリットに仮想発生源が貸与された")
    assert(handleAction(s, "p2", { type: "attack", instanceId: att.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス2")
    assert(handleAction(s, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "回復したスピリットでブロック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス3")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス4")
    assert(!s.players.p2.field.spirits.includes(opp1) && !s.players.p2.field.spirits.includes(opp2), "BP比べ勝利で相手スピリット2体が手札に戻った")
    assert(s.players.p2.hand.length === handBefore + 2, "手札に2枚戻っている")

    // 動かない：元から回復状態のスピリットを選んでも貸与されない
    const s2 = game("dream-already-refreshed", false)
    putSpirit(s2, "p1", BISON, 1) // 回復状態
    resolveAction(s2, "p1", null, dreamAction, undefined, ["white"], "magic", undefined, undefined, DREAM)
    assert(s2.players.p1.turnVirtualInstances.length === 0, "元から回復状態のスピリットには貸与されない")
}

console.log("すべてのチェックに合格しました 🎉（part1707）")
