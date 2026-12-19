// smoke パート1603（BS36-X06 亥の十二神皇カラミティ・ボア：【突進】連鎖バトル＋battleWon winnerFamilyFilter。STAGE4_KEYWORDS.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BOAR = "BS36-X06" // 亥の十二神皇カラミティ・ボア（青・コスト6・神皇/爆蒼・Lv1(1):10000 / Lv2(4):18000）
const COST1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP2000）
const COST2 = "BS01-005" // アイバーン（赤・コスト2・バニラ・BP2000）
const COST3 = "BS01-008" // メタルバーン（赤・コスト3・バニラ・BP3000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・フラッシュ：BP4000以下1体破壊）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・フラッシュ：バトル終了時アタックステップ終了）
const DESCARABIA = "BS07-016" // 冥勇士デスカラビア（紫・コスト5・破壊時デッキ上1破棄→紫スピリットなら場に残る）
const NIOU_WALL = "BS14-101" // 仁王壁（緑・バースト：相手による自分のスピリット破壊後、ボイド→リザーブ+1）
const SARABLADE = "BS35-011" // 戊の戦馬サラブレード（赤・コスト9・十冠/皇獣・Lv1:12000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BOAR).name === "亥の十二神皇カラミティ・ボア" && getCard(BOAR).type === "spirit", "BOARは亥の十二神皇カラミティ・ボア")
    assert(getCard(COST1).cost === 1 && getCard(COST2).cost === 2 && getCard(COST3).cost === 3, "COST1/2/3のコスト確認")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス", "FLAME_DANCE")
    assert(getCard(SILENT_WALL).name === "サイレントウォール", "SILENT_WALL")
    assert(getCard(DESCARABIA).name === "冥勇士デスカラビア", "DESCARABIA")
    assert(getCard(NIOU_WALL).name === "仁王壁", "NIOU_WALL")
    assert(getCard(SARABLADE).family.includes("十冠"), "SARABLADEは十冠")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => COST1)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    const first = s.priorityPlayer
    const second: PlayerId = first === "p1" ? "p2" : "p1"
    assert(handleAction(s, first, { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, second, { type: "pass" }) === null, "フラッシュパス2")
}

console.log("=== 1. ①【封印】＋②【突進】連鎖バトル（疲労指定・3体連鎖→対象不在で終了：Q5954/Q5955/Q5957） ===")
{
    const s = game("case1")
    const boar = put(s, "p1", BOAR, 1) // Lv1(10000)
    // ソウルコアをカラミティ・ボアの上に置く（アタック時の【封印】でライフへ移る）
    s.players.p1.soulCore = { zone: "instance", instanceId: boar.instanceId }
    boar.cores = 2 // ソウルコアをライフへ移してもLv1維持
    const e1 = put(s, "p2", COST1, 1, true) // 疲労状態のコスト1（Q5955）
    const e2 = put(s, "p2", COST2, 1, false)
    const e3 = put(s, "p2", COST3, 1, false)

    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "アタック宣言成功")
    assert((s.players.p1.soulCore as { zone: string }).zone === "life", "①【封印】でソウルコアがライフへ移った")
    assert(s.battle?.blockerInstanceId === e1.instanceId, "最低コスト（疲労状態）のコスト1が強制ブロックした")
    assert(s.isFlashTiming === true, "1体目ブロック後にフラッシュ②が開いている（Q5961）")

    closeFlash(s)
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== e1.instanceId), "1体目（コスト1）がBP比べで破壊された")
    assert(s.battle?.blockerInstanceId === e2.instanceId, "2体目（コスト2）へブロック宣言が戻って強制ブロックした")
    assert(s.isFlashTiming === true, "2体目ブロック後にフラッシュ②が開いている（Q5961）")

    closeFlash(s)
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== e2.instanceId), "2体目（コスト2）が破壊された")
    assert(s.battle?.blockerInstanceId === e3.instanceId, "3体目（コスト3）へブロック宣言が戻って強制ブロックした")

    closeFlash(s)
    assert(s.players.p2.field.spirits.length === 0, "3体目（コスト3）も破壊された")
    assert(s.battle === null, "次の対象がいないので通常通りバトル終了（Q5957）")
    assert(s.players.p2.life === 5, "ブロックされ続けたため相手ライフは減らない")
}

console.log("=== 2. ②【突進】動かない場面（非封印時／最初の対象不在：Q5968） ===")
{
    // 2a: 非封印時（ソウルコアがリザーブ）
    const s = game("case2a")
    const boar = put(s, "p1", BOAR, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    put(s, "p2", COST1, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "非封印時アタック")
    assert(s.battle?.directed === false && s.battle?.tosshin === undefined, "非封印時は【突進】が発揮しない")

    // 2b: 封印時だが相手スピリット0体（Q5968）
    const s2 = game("case2b")
    const boar2 = put(s2, "p1", BOAR, 1)
    s2.players.p1.soulCore = { zone: "life" }
    assert(handleAction(s2, "p1", { type: "attack", instanceId: boar2.instanceId }) === null, "相手不在アタック")
    assert(s2.battle?.directed === false && s2.battle?.tosshin === undefined, "最初の対象不在時は【突進】不発で連鎖も立たない")
}

console.log("=== 3. ②【突進】青耐性持ちを除外して次の最低コストを指定（Q5956） ===")
{
    const s = game("case3")
    const boar = put(s, "p1", BOAR, 1)
    s.players.p1.soulCore = { zone: "life" }
    const armored = put(s, "p2", COST1, 1) // コスト1に【装甲：青】を付与
    const e2 = put(s, "p2", COST2, 1)
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "instance", instanceId: armored.instanceId },
        until: "turn",
        content: [{ type: "keyword", keyword: "armor", colors: ["blue"] }],
    })
    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "アタック")
    assert(s.battle?.blockerInstanceId === e2.instanceId, "【装甲：青】のコスト1を除外してコスト2を指定した（Q5956）")
}

console.log("=== 4. ②【突進】フラッシュ②中の効果破壊→フラッシュ終了時にブロック宣言へ戻る（Q5962）＋サイレントウォール（Q5963） ===")
{
    const s = game("case4")
    const boar = put(s, "p1", BOAR, 1)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = [FLAME_DANCE]
    s.players.p2.hand = [SILENT_WALL]
    const e1 = put(s, "p2", COST1, 1)
    const e2 = put(s, "p2", COST2, 4) // Lv2(BP6000)にしてフレイムダンス(BP4000以下)が確実にe1を破壊するようにする

    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "アタック")
    assert(s.battle?.blockerInstanceId === e1.instanceId, "コスト1が強制ブロック")
    // フラッシュ②：防御側がサイレントウォール使用
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "サイレントウォール使用")
    assert(s.endAttackStepAfterBattle === true, "バトル終了時アタックステップ終了が予約された")
    // アタック側がフレイムダンスでブロッカー（コスト1）を効果破壊
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フレイムダンス使用")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== e1.instanceId), "コスト1が効果破壊された")
    assert(s.isFlashTiming === true, "効果破壊後もフラッシュ②が継続中（Q5962）")
    assert(s.battle?.tosshin?.nextTargetId === e2.instanceId, "次の指定先としてコスト2が控えられた")
    // フラッシュ②終了 → バトル解決せずブロック宣言へ戻る（アタックステップも終了しない）
    closeFlash(s)
    assert(s.turnPlayer === "p1" && s.phase === "attack", "バトル継続中のためアタックステップ終了しない（Q5963）")
    assert(s.battle?.blockerInstanceId === e2.instanceId, "フラッシュ終了時にコスト2が強制ブロックした（Q5962）")
    // 2体目もBP比べで破壊 → 次の対象なし → バトル終了 → サイレントウォールでターン終了
    closeFlash(s)
    assert(s.battle === null, "バトル終了")
    assert(s.turnPlayer === "p2", "バトル終了に伴ってサイレントウォールが発動しターンが移った")
}

console.log("=== 5. ②【突進】対話あり（同コスト選択再開・フィールドに残る順Q5964・破壊後バーストQ5966） ===")
{
    // 5a: 同コスト複数体の選択待ち→再開
    const s = game("case5a", true)
    const boar = put(s, "p1", BOAR, 1)
    s.players.p1.soulCore = { zone: "life" }
    const e1a = put(s, "p2", COST1, 1)
    const e1b = put(s, "p2", COST1, 1)

    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "対話アタック")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "同コスト2体で対象選択待ちが出た")
    assert(s.pendingChoice!.candidates.length === 2, "候補は同コストの2体")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: e1b.instanceId }) === null, "e1bを選択して再開")
    assert(s.battle?.blockerInstanceId === e1b.instanceId, "選んだe1bが強制ブロックした")
    closeFlash(s)
    assert(s.battle?.blockerInstanceId === e1a.instanceId, "e1b破壊後、残るe1aへ連鎖ブロックした")

    // 5b-1: Q5964「フィールドに残る」より先に【突進】を解決 → 連鎖する
    const s2 = game("case5b1", true)
    const boar2 = put(s2, "p1", BOAR, 1)
    s2.players.p1.soulCore = { zone: "life" }
    const desc = put(s2, "p2", DESCARABIA, 1) // コスト5
    const eBig = put(s2, "p2", SARABLADE, 1) // コスト9（デスカラビアより高コスト）
    s2.players.p2.deck = [DESCARABIA, ...s2.players.p2.deck] // 紫スピリットをデッキ上へ

    assert(handleAction(s2, "p1", { type: "attack", instanceId: boar2.instanceId }) === null, "デスカラビアへ突進アタック")
    assert(s2.battle?.blockerInstanceId === desc.instanceId, "デスカラビアが強制ブロック")
    closeFlash(s2)
    assert(s2.pendingChoice?.kind === "option", "破壊待機列の解決順選択が出た")
    const tosshinOpt = s2.pendingChoice!.options!.find((o) => o.includes("突進"))
    assert(tosshinOpt !== undefined, "選択肢に【突進】がある")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: tosshinOpt! }) === null, "【突進】を先に解決")
    if (s2.pendingChoice?.kind === "option") {
        assert(handleAction(s2, s2.pendingChoice.pid, { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "デスカラビア復活確認に承諾")
    }
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === desc.instanceId), "デスカラビアはフィールドに残った")
    assert(s2.battle?.blockerInstanceId === eBig.instanceId, "【突進】先解決により次のスピリットへ連鎖ブロックした（Q5964）")

    // 5b-2: Q5964「フィールドに残る」を先に解決 → 【突進】は空振りし連鎖しない
    const s3 = game("case5b2", true)
    const boar3 = put(s3, "p1", BOAR, 1)
    s3.players.p1.soulCore = { zone: "life" }
    const desc3 = put(s3, "p2", DESCARABIA, 1)
    put(s3, "p2", SARABLADE, 1)
    s3.players.p2.deck = [DESCARABIA, ...s3.players.p2.deck]

    assert(handleAction(s3, "p1", { type: "attack", instanceId: boar3.instanceId }) === null, "デスカラビアへ突進アタック2")
    closeFlash(s3)
    assert(s3.pendingChoice?.kind === "option", "解決順選択が出た2")
    const descOpt = s3.pendingChoice!.options!.find((o) => o.includes("デスカラビア"))
    assert(descOpt !== undefined, "選択肢にデスカラビアがある")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: descOpt! }) === null, "デスカラビアを先に解決")
    if (s3.pendingChoice?.kind === "option") {
        assert(handleAction(s3, s3.pendingChoice.pid, { type: "resolveChoice", option: s3.pendingChoice.options![0]! }) === null, "デスカラビア復活確認に承諾2")
    }
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === desc3.instanceId), "デスカラビアはフィールドに残った")
    assert(s3.battle === null, "残る先解決で【突進】空振り→連鎖せずバトル終了（Q5964）")

    // 5c: Q5966 破壊後バーストはブロック宣言に戻る前に解決する
    const s4 = game("case5c", false)
    const boar4 = put(s4, "p1", BOAR, 1)
    s4.players.p1.soulCore = { zone: "life" }
    put(s4, "p2", COST1, 1)
    const eNext = put(s4, "p2", COST2, 1)
    placeBurst(s4, "p2", NIOU_WALL)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: boar4.instanceId }) === null, "バーストあり突進アタック")
    closeFlash(s4)
    assert(s4.players.p2.burst === null, "破壊後バーストが発動した（Q5966）")
    const burstIdx = s4.log.findIndex((l) => l.includes("仁王壁"))
    const chainIdx = s4.log.findIndex((l) => l.includes("ブロック宣言タイミングに戻り"))
    assert(burstIdx >= 0 && chainIdx > burstIdx, "破壊後バースト解決の後にブロック宣言タイミングへ戻った（Q5966）")
    assert(s4.battle?.blockerInstanceId === eNext.instanceId, "バースト解決後にブロック宣言へ戻ってコスト2が強制ブロックした（Q5966）")
}

console.log("=== 6. ③Lv2『自ア』神皇/十冠をブロックしたスピリットが消滅/破壊時8枚破棄（winnerFamilyFilter） ===")
{
    // 6a: カラミティ・ボア Lv2 自身（神皇）をブロックしたスピリットが破壊 → 8枚破棄
    const s = game("case6a")
    const boar = put(s, "p1", BOAR, 4) // Lv2(18000)
    s.players.p1.soulCore = { zone: "reserve" } // 非封印で通常アタック
    const e1 = put(s, "p2", COST1, 1)
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId }) === null, "ボアLv2アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: e1.instanceId }) === null, "コスト1ブロック")
    closeFlash(s)
    assert(s.players.p2.deck.length === deckBefore - 8, "神皇（自身）をブロックしたスピリット破壊で相手デッキ8枚破棄")

    // 6b: 味方の「十冠」スピリットをブロックしたスピリットが破壊 → 8枚破棄
    const s2 = game("case6b")
    put(s2, "p1", BOAR, 4) // Lv2 で場に待機
    const ally = put(s2, "p1", SARABLADE, 1) // 十冠
    const e2 = put(s2, "p2", COST1, 1)
    const deckBefore2 = s2.players.p2.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "十冠アタック")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: e2.instanceId }) === null, "ブロック")
    closeFlash(s2)
    assert(s2.players.p2.deck.length === deckBefore2 - 8, "味方の十冠をブロックしたスピリット破壊で相手デッキ8枚破棄")

    // 6c: 味方の非神皇/非十冠スピリットでは発揮しない（winnerFamilyFilter の動かない場面）
    const s3 = game("case6c")
    put(s3, "p1", BOAR, 4) // Lv2
    const nonFamily = put(s3, "p1", COST3, 1) // 機竜（BP3000）
    const e3 = put(s3, "p2", COST1, 1) // BP2000
    const deckBefore3 = s3.players.p2.deck.length
    assert(handleAction(s3, "p1", { type: "attack", instanceId: nonFamily.instanceId }) === null, "非神皇/十冠アタック")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: e3.instanceId }) === null, "ブロック")
    closeFlash(s3)
    assert(s3.players.p2.deck.length === deckBefore3, "非神皇/非十冠スピリットでは8枚破棄が発揮しない")

    // 6d: カラミティ・ボア Lv1 では③が発揮しない
    const s4 = game("case6d")
    const boarLv1 = put(s4, "p1", BOAR, 1) // Lv1
    s4.players.p1.soulCore = { zone: "reserve" }
    const e4 = put(s4, "p2", COST1, 1)
    const deckBefore4 = s4.players.p2.deck.length
    assert(handleAction(s4, "p1", { type: "attack", instanceId: boarLv1.instanceId }) === null, "ボアLv1アタック")
    closeFlash(s4)
    assert(handleAction(s4, "p2", { type: "block", instanceId: e4.instanceId }) === null, "ブロック")
    closeFlash(s4)
    assert(s4.players.p2.deck.length === deckBefore4, "Lv1では③の8枚破棄が発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1603）")
