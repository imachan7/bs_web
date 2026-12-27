// smoke パート2111（CB08-021 バガモンバグスター：FCB08-4 trashExcludeCountAs＋相手による破壊時ドロー×2）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import {
    extraExcludeDisplayCount,
    extraExcludeHasChoice,
    extraExcludeSatisfies,
} from "../../shared/rules/summonExtraExclude"

const BAGAMON = "CB08-021" // バガモンバグスター（紫・コスト3・Lv1:1/Lv2:3/Lv3:4）
const GEMDEUS = "CB06-041" // ゲムデウスバグスター（紫・コスト12・summonExtraExclude 13）
const LOVELICA = "CB06-029" // ラヴリカバグスター（「バグスター」含む）
const PARADOX = "CB06-058" // 仮面ライダーパラドクス パズルゲーマー レベル50（「パラド」含む）
const POPPY = "CB08-040" // 仮面ライダーポッピー ときめきクライシスゲーマー レベルX（「ポッピー」含む）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・対象外スピリット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BAGAMON).name === "バガモンバグスター" && getCard(BAGAMON).type === "spirit", "BAGAMONはバガモンバグスター")
    assert(getCard(GEMDEUS).name === "ゲムデウスバグスター" && getCard(GEMDEUS).type === "spirit", "GEMDEUSはゲムデウスバグスター")
    assert(getCard(LOVELICA).name.includes("バグスター"), "LOVELICAはバグスターを含む")
    assert(getCard(PARADOX).name.includes("パラド"), "PARADOXはパラドを含む")
    assert(getCard(POPPY).name.includes("ポッピー"), "POPPYはポッピーを含む")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

console.log("=== 1. CB08-021 がトラッシュに無ければ13枚要る ===")
{
    const s = game("cb08-021-no-trash")
    s.players.p1.hand = [GEMDEUS]
    // バグスター・パラド・ポッピーを含むが、CB08-021 自身がトラッシュに無いので1枚分のまま
    s.players.p1.trashCards = [LOVELICA, LOVELICA, PARADOX, PARADOX, POPPY, POPPY, VANILLA]
    const err7 = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6] })
    assert(err7 !== null, "021がトラッシュに無ければ7枚では召喚できないべき")
    assert(s.players.p1.field.spirits.length === 0, "拒否時は場に出ないべき")

    // 12枚でも不可
    s.players.p1.trashCards = Array(12).fill(LOVELICA)
    const err12 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err12 !== null, "021がトラッシュに無ければ12枚では召喚できないべき")

    // 13枚あれば召喚できる
    s.players.p1.trashCards = Array(13).fill(LOVELICA)
    const err13 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err13 === null, `13枚あれば召喚できるべき: ${err13}`)
    assert(s.players.p1.excludedCards.length === 13, "13枚除外されるべき")
}

console.log("=== 2. CB08-021 がトラッシュにあれば、対象6枚＋ほか1枚の7枚で召喚できる ===")
{
    const s = game("cb08-021-six-plus-one")
    s.players.p1.hand = [GEMDEUS]
    // 021自身＋ラヴリカ＋パラドクス×2＋ポッピー×2（対象6枚＝12枚分）＋ロクケラトプス1枚（1枚分）＝計7枚で13枚分
    s.players.p1.trashCards = [BAGAMON, LOVELICA, PARADOX, PARADOX, POPPY, POPPY, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6] })
    assert(err === null, `対象6枚＋ほか1枚の7枚で召喚できるべき: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GEMDEUS), "ゲムデウスバグスターが場に出るべき")
    assert(s.players.p1.excludedCards.length === 7, `除外枚数は7枚であるべき: ${s.players.p1.excludedCards.length}`)
    assert(s.players.p1.trashCards.length === 0, "トラッシュは空になるべき")
}

console.log("=== 3. 対象7枚（12＋2＝14）も、1枚分と数えれば13になるので通る ===")
{
    const s = game("cb08-021-seven-double")
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = [BAGAMON, LOVELICA, LOVELICA, PARADOX, PARADOX, POPPY, POPPY]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6] })
    assert(err === null, `対象7枚（2枚分×7＝14→1枚分扱い混ぜて13）で召喚できるべき: ${err}`)
    assert(s.players.p1.excludedCards.length === 7, "7枚除外されるべき")
}

console.log("=== 4. 対象でないカードは1枚分のまま／13枚分に足りなければ断る ===")
{
    const s = game("cb08-021-non-target-and-short")
    s.players.p1.hand = [GEMDEUS]
    // 021(2) + VANILLA×10(10) = 12枚分 → 足りない
    s.players.p1.trashCards = [BAGAMON, ...Array(10).fill(VANILLA)]
    const errShortVanilla = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    })
    assert(errShortVanilla !== null, "021(2)＋対象外10枚(10)＝12枚分は断るべき")

    // 対象5枚(10)＋対象外2枚(2)＝12枚分 → 足りない
    s.players.p1.trashCards = [BAGAMON, LOVELICA, PARADOX, POPPY, POPPY, VANILLA, VANILLA]
    const errShortMix = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6],
    })
    assert(errShortMix !== null, "対象5枚(10)＋対象外2枚(2)＝12枚分は断るべき")

    // 021(2) + VANILLA×11(11) = 13枚分 → 通る
    s.players.p1.trashCards = [BAGAMON, ...Array(11).fill(VANILLA)]
    const errExact = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    })
    assert(errExact === null, `021(2)＋対象外11枚(11)＝13枚分は通るべき: ${errExact}`)
    assert(s.players.p1.excludedCards.length === 12, "12枚除外されるべき")
}

console.log("=== 5. AI／自動選択は2枚分を使って少ない枚数で済ませる ===")
{
    const s = game("cb08-021-ai-auto")
    s.players.p1.hand = [GEMDEUS]
    // 対象7枚＋対象外6枚＝計13枚ある状態で indices 省略 → 対象を使って7枚だけで済ませる（6枚残る）
    s.players.p1.trashCards = [
        VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA,
        BAGAMON, LOVELICA, LOVELICA, PARADOX, PARADOX, POPPY, POPPY,
    ]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `AI自動選択で召喚できるべき: ${err}`)
    assert(s.players.p1.excludedCards.length === 7, `2枚分優先で7枚だけ除外されるべき: ${s.players.p1.excludedCards.length}`)
    assert(s.players.p1.trashCards.length === 6, `残りの6枚はトラッシュに残るべき: ${s.players.p1.trashCards.length}`)
}

console.log("=== 6. 画面共有の数え方（7/13枚・13/13枚・選ぶ余地判定） ===")
{
    const s = game("cb08-021-ui-shared")
    const gemdeus = getCard(GEMDEUS)
    s.players.p1.trashCards = [BAGAMON, LOVELICA, PARADOX, POPPY, LOVELICA, PARADOX, POPPY, VANILLA]
    // 対象3枚(6)＋対象外1枚(1)＝7/13枚
    assert(extraExcludeDisplayCount(s, "p1", gemdeus, [0, 1, 2, 7], 13) === 7, "対象3枚＋ほか1枚は7/13枚と表示されるべき")
    assert(!extraExcludeSatisfies(s, "p1", gemdeus, [0, 1, 2, 7], 13), "7/13枚はまだ決定できないべき")
    // 対象6枚(12)＋対象外1枚(1)＝13/13枚
    assert(extraExcludeDisplayCount(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 7], 13) === 13, "対象6枚＋ほか1枚は13/13枚と表示されるべき")
    assert(extraExcludeSatisfies(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 7], 13), "13/13枚で決定できるべき")
    // 対象7枚(14)も13/13枚で決定可能
    assert(extraExcludeDisplayCount(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 6], 13) === 13, "対象7枚(14)は13/13枚と表示されるべき")
    assert(extraExcludeSatisfies(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 6], 13), "対象7枚で決定できるべき")
    // 対象7枚＋対象外1枚（計15枚分）→ 選ぶ余地あり
    assert(extraExcludeHasChoice(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 6, 7], 13), "15枚分あれば選ぶ余地があるべき")
    // 対象6枚＋対象外1枚（計13枚分）→ 全除外しかないので選ぶ余地なし
    assert(!extraExcludeHasChoice(s, "p1", gemdeus, [0, 1, 2, 3, 4, 5, 7], 13), "ちょうど13枚分は選ぶ余地なしであるべき")
}

console.log("=== 7. 対話あり（interactiveTargets: true）の効果召喚で2枚分を選んで再開 ===")
{
    const s = game("cb08-021-interactive-effect-summon", true)
    s.players.p1.hand = [GEMDEUS]
    // 対象7枚(14)＋対象外2枚(2)＝16枚分（選ぶ余地あり）
    s.players.p1.trashCards = [BAGAMON, LOVELICA, LOVELICA, PARADOX, PARADOX, POPPY, POPPY, VANILLA, VANILLA]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", pick: { cardType: "spirit" } })
    // 対象6枚（index 0〜5）＋対象外1枚（index 7）を1枚ずつ選ぶ
    for (const idx of [0, 1, 2, 3, 4, 5, 7]) {
        assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "trash", `index ${idx} 選択時はトラッシュ選択待ちであるべき`)
        const err = handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx })
        assert(err === null, `index ${idx} の選択が通るべき: ${err}`)
    }
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "維持コア配置の選択が通るべき")
    }
    assert(s.pendingChoice === null, "選択がすべて完了しているべき")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GEMDEUS), "ゲムデウスバグスターが効果召喚されるべき")
    assert(s.players.p1.excludedCards.length === 7, `選んだ7枚だけ除外されるべき: ${s.players.p1.excludedCards.length}`)
    assert(s.players.p1.trashCards.length === 2, "選ばなかった2枚はトラッシュに残るべき")
}

console.log("=== 8. 相手による破壊時ドロー（Lv1で1枚・Lv2で2枚・自分による破壊は0枚） ===")
{
    // Lv1（コア1）：相手の効果で破壊 → 1枚ドロー（e2のみ）
    const s1 = game("cb08-021-destroy-lv1")
    const sp1 = put(s1, "p1", BAGAMON, 1)
    const handBefore1 = s1.players.p1.hand.length
    destroySpirit(s1, "p1", sp1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s1.players.p1.hand.length === handBefore1 + 1, `Lv1相手破壊時は1枚ドローすべき: +${s1.players.p1.hand.length - handBefore1}`)

    // Lv2（コア3）：相手の効果で破壊 → 2枚ドロー（e2＋e3）
    const s2 = game("cb08-021-destroy-lv2")
    const sp2 = put(s2, "p1", BAGAMON, 3)
    const handBefore2 = s2.players.p1.hand.length
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.length === handBefore2 + 2, `Lv2相手破壊時は2枚ドローすべき: +${s2.players.p1.hand.length - handBefore2}`)

    // 自分の効果で破壊：ドローしない
    const s3 = game("cb08-021-destroy-self")
    const sp3 = put(s3, "p1", BAGAMON, 3)
    const handBefore3 = s3.players.p1.hand.length
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s3.players.p1.hand.length === handBefore3, "自分の効果による破壊ではドローしないべき")
}

console.log("✅ part2111（CB08-021 バガモンバグスター）すべて通過")
