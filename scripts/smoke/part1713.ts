// smoke パート1713（BS38 u10：F20 ownHandDiscardedByEffect・F21 burstActivatedFromHand・N3 手札バースト複数宣言後解決・Uハンド全色・levelAs 拡張）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const NEXUS_065 = "BS38-065" // No.36 バーチャスアイランド（青・ネクサス・コスト4）
const MAGIC_076 = "BS38-076" // ハイドロリックウェーブ（青・マジック・コスト5）
const SPIRIT_RV021 = "BS38-RV021" // 巨人勇者ペルセウス（青・スピリット・コスト9）
const MAGIC_RV041 = "BS38-RV041" // エリダヌスフラッド（青・マジック・コスト6）
const ULT_X06 = "BS38-X06" // 獄海の四魔卿イル・イマージョ（青・アルティメット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const DRAW_SUMMON = "BS01-038" // スケル・バイパー（紫・スピリット・コスト4・召喚時1ドロー）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・マジック・フラッシュ：BP4000以下破壊）
const RED_BURST = "BS14-091" // 双光気弾（赤・マジック・バースト：相手による破壊後2ドロー）
const ULT_REFRESH = "BS24-039" // ワイバーンベリル（白・スピリット・Lv2 ownUltimateAttacked で回復）
const STRONG_DRAW = "SD02-017" // ストロングドロー（青・マジック・メイン3ドロー2破棄）
const SPIRIT_RV019 = "BS38-RV019" // 黒獣王ケフェウス（Lv2：自分のアタックステップ、合体スピリットを最高Lvとして扱う）
const SPIRIT_RV020 = "BS38-RV020" // 星海獣シー・サーペンダー（Lv2：相手のアタックステップ、コスト4以下はアタックできない）
const DAMAS = "BS19-009" // 流星の剣使いダマスクス（赤スピリット・コスト5・最高Lv3）
const CANNON = "BS10-062" // 砲凰竜フェニック・キャノン（赤ブレイヴ・合体条件：コスト3以上）
const COST4 = "BS01-038" // スケル・バイパー（紫スピリット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NEXUS_065).name === "No.36 バーチャスアイランド" && getCard(NEXUS_065).type === "nexus", "NEXUS_065 は BS38-065")
    assert(getCard(MAGIC_076).name === "ハイドロリックウェーブ" && getCard(MAGIC_076).type === "magic", "MAGIC_076 は BS38-076")
    assert(getCard(SPIRIT_RV021).name === "巨人勇者ペルセウス" && getCard(SPIRIT_RV021).type === "spirit", "SPIRIT_RV021 は BS38-RV021")
    assert(getCard(MAGIC_RV041).name === "エリダヌスフラッド" && getCard(MAGIC_RV041).type === "magic", "MAGIC_RV041 は BS38-RV041")
    assert(getCard(ULT_X06).name === "獄海の四魔卿イル・イマージョ" && getCard(ULT_X06).type === "ultimate", "ULT_X06 は BS38-X06")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA はコスト1バニラ")
    assert(getCard(DRAW_SUMMON).name === "スケル・バイパー" && getCard(DRAW_SUMMON).cost === 4, "DRAW_SUMMON は召喚時ドロー")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "FLAME_DANCE は BP4000 以下破壊")
    assert(getCard(RED_BURST).name === "双光気弾" && getCard(RED_BURST).colors.includes("red"), "RED_BURST は赤バースト")
    assert(getCard(ULT_REFRESH).name === "ワイバーンベリル" && getCard(ULT_REFRESH).type === "spirit", "ULT_REFRESH は ownUltimateAttacked")
    assert(getCard(STRONG_DRAW).name === "ストロングドロー" && getCard(STRONG_DRAW).type === "magic", "STRONG_DRAW は3ドロー2破棄")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putUnit(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoulCore = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else if (card.type === "nexus") {
        s.players[pid].field.nexuses.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    if (withSoulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function setTurn(s: GameState, pid: PlayerId): void {
    s.turnPlayer = pid
    s.phase = "main"
}

function pickOption(s: GameState, pid: PlayerId, index: number): string | null {
    const opts = s.pendingChoice?.options ?? []
    const opt = opts[index < 0 ? opts.length + index : index]
    if (opt === undefined) return "選択肢なし"
    return handleAction(s, pid, { type: "resolveChoice", option: opt })
}

function pickCard(s: GameState, pid: PlayerId, pos = 0): string | null {
    const idx = s.pendingChoice?.cardIndices?.[pos]
    if (idx === undefined) return "カード候補なし"
    return handleAction(s, pid, { type: "resolveChoice", cardIndex: idx })
}

console.log("=== 1. F20（ownHandDiscardedByEffect / BS38-065）：動く場面（効果破棄＋同名ターン1回） ===")
{
    const s = game("f20_ok")
    const n1 = putUnit(s, "p1", NEXUS_065, 0)
    const n2 = putUnit(s, "p1", NEXUS_065, 0)
    s.players.p1.hand = [STRONG_DRAW, STRONG_DRAW, VANILLA]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "1回目のストロングドロー使用")
    assert(n1.cores + n2.cores === 1, `効果で手札を破棄したら同名ターン1回でコア+1（合計=${n1.cores + n2.cores}）`)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2回目のストロングドロー使用")
    assert(n1.cores + n2.cores === 1, `同じターン2回目の効果破棄では増えない（合計=${n1.cores + n2.cores}）`)
}

console.log("=== 2. F20（BS38-065）：動かない場面（召喚は効果破棄でない）＋Lv2 最高Lv扱い ===")
{
    const s = game("f20_no")
    const n = putUnit(s, "p1", NEXUS_065, 3, true)
    const sp = putUnit(s, "p1", SPIRIT_RV021, 1)
    const ult = putUnit(s, "p1", ULT_X06, 1)
    s.players.p1.hand = [VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "バニラを召喚")
    assert(n.cores === 3, `召喚で手札が減っても効果破棄ではないのでコアは増えない（cores=${n.cores}）`)
    // メインステップ中は Lv2 の最高Lv扱いが効かない
    assert(currentLevel(sp).level === 1 && currentLevel(ult).level === 3, `メインステップ中は通常Lv（sp=${currentLevel(sp).level}, ult=${currentLevel(ult).level}）`)
    // アタックステップに入るとソウルコアありの BS38-065 Lv2 でスピリット・アルティメットとも最高Lv
    handleAction(s, "p1", { type: "nextPhase" })
    assert(currentLevel(sp).level === 2, `アタックステップ中はスピリットが最高Lv2（実際=${currentLevel(sp).level}）`)
    assert(currentLevel(ult).level === 5, `アタックステップ中はアルティメットが最高Lv5（実際=${currentLevel(ult).level}）`)
    // ソウルコアを外すと通常Lvに戻る
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(currentLevel(sp).level === 1 && currentLevel(ult).level === 3, `ソウルコアが無ければ通常Lv（sp=${currentLevel(sp).level}, ult=${currentLevel(ult).level}）`)
}

console.log("=== 3. F21（burstActivatedFromHand）：BS38-076 手札から発動 vs セットから発動 ===")
{
    // 動く場面：Uハンドで手札から発動 → 3ドロー後 1枚破棄
    const sHand = game("f21_076_hand", true)
    setTurn(sHand, "p2")
    putUnit(sHand, "p1", ULT_X06, 1)
    sHand.players.p1.hand = [MAGIC_076, VANILLA, VANILLA]
    sHand.players.p2.hand = [DRAW_SUMMON]
    const errH = handleAction(sHand, "p2", { type: "summon", handIndex: 0 })
    assert(errH === null, `相手がスケル・バイパーを召喚（err=${errH}）`)
    assert(sHand.pendingChoice?.kind === "option", `Uハンドで BS38-076 の発動確認が出る（実際=${sHand.pendingChoice?.kind}）`)
    assert(pickOption(sHand, "p1", 0) === null, "手札バーストを発動")
    // 破棄枚数の選択が出る（手札発動なので1枚だけ）
    assert(sHand.pendingChoice?.kind === "card", `手札破棄の選択が出る（実際=${sHand.pendingChoice?.kind}）`)
    assert(pickCard(sHand, "p1", 0) === null, "1枚破棄を選ぶ")
    // フラッシュ発揮の確認を断る
    if (sHand.pendingChoice?.kind === "option") {
        pickOption(sHand, "p1", -1)
    }
    assert(sHand.players.p1.hand.length === 4, `手札発動は 2枚→+3ドロー→-1破棄=4枚（実際=${sHand.players.p1.hand.length}）`)

    // 動かない場面：セットから発動 → 3ドロー後 2枚破棄
    const sSet = game("f21_076_set")
    setTurn(sSet, "p2")
    placeBurst(sSet, "p1", MAGIC_076)
    sSet.players.p1.hand = [VANILLA, VANILLA]
    sSet.players.p2.hand = [DRAW_SUMMON]
    const errS = handleAction(sSet, "p2", { type: "summon", handIndex: 0 })
    assert(errS === null, `相手がスケル・バイパーを召喚（セット側 err=${errS}）`)
    assert(sSet.players.p1.hand.length === 3, `セット発動は 2枚→+3ドロー→-2破棄=3枚（実際=${sSet.players.p1.hand.length}）`)
}

console.log("=== 4. F21（burstActivatedFromHand）：BS38-RV021・BS38-RV041 手札発動 vs セット発動 ===")
{
    // BS38-RV021 手札発動：相手アルティメットを破壊できる
    const sHand = game("f21_rv021_hand")
    setTurn(sHand, "p2")
    putUnit(sHand, "p1", ULT_X06, 1)
    putUnit(sHand, "p1", NEXUS_065, 0)
    putUnit(sHand, "p2", ULT_X06, 1)
    sHand.players.p1.hand = [SPIRIT_RV021]
    sHand.players.p2.hand = [DRAW_SUMMON]
    assert(handleAction(sHand, "p2", { type: "summon", handIndex: 0 }) === null, "RV021手札側：相手召喚")
    assert(sHand.players.p2.field.ultimates.length === 0, `RV021 手札発動で相手アルティメットを破壊できる（残=${sHand.players.p2.field.ultimates.length}）`)

    // BS38-RV021 セット発動：相手アルティメットは破壊できない（スピリットのみ）
    const sSet = game("f21_rv021_set")
    setTurn(sSet, "p2")
    putUnit(sSet, "p1", NEXUS_065, 0)
    putUnit(sSet, "p2", ULT_X06, 1)
    placeBurst(sSet, "p1", SPIRIT_RV021)
    sSet.players.p2.hand = [DRAW_SUMMON]
    assert(handleAction(sSet, "p2", { type: "summon", handIndex: 0 }) === null, "RV021セット側：相手召喚")
    assert(sSet.players.p2.field.ultimates.length === 1, `RV021 セット発動では相手アルティメットは破壊されない（残=${sSet.players.p2.field.ultimates.length}）`)

    // BS38-RV041 手札発動：コスト合計10まで破壊（コスト5×2体を破壊）
    const s41Hand = game("f21_rv041_hand")
    setTurn(s41Hand, "p2")
    putUnit(s41Hand, "p1", ULT_X06, 1)
    putUnit(s41Hand, "p2", ULT_X06, 1)
    putUnit(s41Hand, "p2", ULT_X06, 1)
    s41Hand.players.p1.hand = [MAGIC_RV041]
    s41Hand.players.p2.hand = [DRAW_SUMMON]
    assert(handleAction(s41Hand, "p2", { type: "summon", handIndex: 0 }) === null, "RV041手札側：相手召喚")
    assert(s41Hand.players.p2.field.ultimates.length === 0, `RV041 手札発動はコスト合計10までなのでコスト5アルティメット2体を破壊（残=${s41Hand.players.p2.field.ultimates.length}）`)

    // BS38-RV041 セット発動：コスト合計5までなので2体ともは破壊できない
    const s41Set = game("f21_rv041_set")
    setTurn(s41Set, "p2")
    putUnit(s41Set, "p2", ULT_X06, 1)
    putUnit(s41Set, "p2", ULT_X06, 1)
    placeBurst(s41Set, "p1", MAGIC_RV041)
    s41Set.players.p2.hand = [DRAW_SUMMON]
    assert(handleAction(s41Set, "p2", { type: "summon", handIndex: 0 }) === null, "RV041セット側：相手召喚")
    assert(s41Set.players.p2.field.ultimates.length >= 1, `RV041 セット発動はコスト合計5までなのでコスト5アルティメット2体は同時に破壊できない（残=${s41Set.players.p2.field.ultimates.length}）`)
}

console.log("=== 5. Uハンド：全色（BS38-X06-e1）：赤のバーストも手札から発動できる ===")
{
    const s = game("uhand_all_color")
    setTurn(s, "p2")
    putUnit(s, "p1", ULT_X06, 1)
    putUnit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [RED_BURST]
    s.players.p2.hand = [FLAME_DANCE]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフレイムダンスで自スピリット破壊")
    assert(s.players.p1.hand.length === 2, `Uハンド：全色で赤バースト（双光気弾）を発動し2枚ドロー（hand=${s.players.p1.hand.length}）`)
}

console.log("=== 6. N3（BS38-X06-e2）：対話あり複数宣言・他アタック時効果の後解決・離脱後も解決 ===")
{
    const s = game("n3_interactive", true)
    const x06 = putUnit(s, "p1", ULT_X06, 3, true) // Lv4・ソウルコアあり
    const ally = putUnit(s, "p1", ULT_REFRESH, 2) // Lv2（ownUltimateAttacked で回復）
    ally.isRested = true
    putUnit(s, "p2", ULT_X06, 1)
    putUnit(s, "p2", ULT_X06, 1)
    s.players.p1.hand = [MAGIC_076, MAGIC_RV041, VANILLA]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId }) === null, "BS38-X06 がアタック")
    // 同時誘発（BS38-X06-e2 と BS24-039-e3）の解決順選択が出る → BS38-X06-e2 を先に選ぶ
    assert(s.pendingChoice?.kind === "option", "アタック時同時誘発の解決順選択が出る")
    const x06OrderOpt = (s.pendingChoice?.options ?? []).find((o) => o.includes("獄海の四魔卿イル・イマージョ"))
    assert(x06OrderOpt !== undefined, "BS38-X06 のアタック時効果が選択肢にある")
    assert(x06OrderOpt !== undefined && handleAction(s, "p1", { type: "resolveChoice", option: x06OrderOpt }) === null, "BS38-X06 を先に選ぶ")
    // 任意効果の発揮確認（「発動する」= options[0]）
    assert(s.pendingChoice?.kind === "option", "ソウルドライブの発揮確認が出る")
    assert(pickOption(s, "p1", 0) === null, "ソウルドライブを発揮する")
    // ソウルコア除外の支払い確認（pay）が出る場合は支払う（options[0]）
    if (s.pendingChoice?.kind === "option") {
        assert(pickOption(s, "p1", 0) === null, "ソウルコアを除外する")
    }
    // ソウルコアがゲームから除外され、手札バースト選択が出る（VANILLA は候補に入らない）
    assert(s.players.p1.soulCore?.zone === "removed", `ソウルコアがゲームから除外された（zone=${s.players.p1.soulCore?.zone}）`)
    assert(s.pendingChoice?.kind === "card", `1枚目の手札バースト選択が出る（kind=${s.pendingChoice?.kind}）`)
    assert((s.pendingChoice?.cardIndices?.length ?? 0) === 2, `バースト2枚だけが候補（実際=${s.pendingChoice?.cardIndices?.length}）`)
    // 1枚目：BS38-076（cardIndices[0]）を宣言
    assert(pickCard(s, "p1", 0) === null, "1枚目 BS38-076 を宣言")
    // 2枚目：BS38-RV041 を宣言
    assert(s.pendingChoice?.kind === "card" && (s.pendingChoice?.cardIndices?.length ?? 0) === 1, "2枚目の手札バースト選択が出る")
    assert(pickCard(s, "p1", 0) === null, "2枚目 BS38-RV041 を宣言")
    // 宣言直後：他のアタック時効果（ワイバーンベリル回復）がバースト解決より前に解決する（Q19472）
    const allyNow = s.players.p1.field.spirits.find((i) => i.instanceId === ally.instanceId)
    assert(allyNow?.isRested === false, "他のアタック時効果（ワイバーンベリル回復）がバースト解決より前に解決した")
    // 1枚目の BS38-076 の手札破棄選択に入っている
    assert(s.pendingChoice?.kind === "card", `1枚目の宣言バースト（BS38-076）の破棄選択に入った（kind=${s.pendingChoice?.kind}）`)
    // Q19473：解決途中で BS38-X06 が場を離れても残りの宣言バーストはそのまま解決する
    s.players.p1.field.ultimates = s.players.p1.field.ultimates.filter((i) => i.instanceId !== x06.instanceId)
    // BS38-076 の1枚破棄を選ぶ（手札発動扱い）
    assert(pickCard(s, "p1", 0) === null, "BS38-076 の1枚破棄を選ぶ")
    // BS38-076 のフラッシュ確認を断る
    if (s.pendingChoice?.kind === "option") {
        pickOption(s, "p1", -1)
    }
    // 2枚目の BS38-RV041（コスト合計10破壊）の選択が出る → トグル選択で相手アルティメット2体とも選んで確定する
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        if (s.pendingChoice.kind === "target") {
            const selected = s.pendingChoice.selectedIds ?? []
            const nextId = s.pendingChoice.candidates.find((id) => !selected.includes(id))
            if (nextId !== undefined) {
                handleAction(s, "p1", { type: "resolveChoice", instanceId: nextId })
            } else {
                handleAction(s, "p1", { type: "resolveChoice" })
            }
        } else if (s.pendingChoice.kind === "option") {
            pickOption(s, "p1", -1)
        } else {
            break
        }
    }
    assert(s.players.p1.hand.length === 3, `BS38-076 が手札発動扱いで 1枚→+3ドロー→-1破棄=3枚（実際=${s.players.p1.hand.length}）`)
    assert(s.players.p2.field.ultimates.length === 0, `BS38-X06 離脱後も2枚目 BS38-RV041 が解決しコスト5×2体を破壊（残=${s.players.p2.field.ultimates.length}）`)
}

console.log("=== 7. N3（BS38-X06-e2）：動かない場面（ソウルコア無しでは発動しない） ===")
{
    const s = game("n3_no_soulcore")
    const x06 = putUnit(s, "p1", ULT_X06, 3, false) // Lv4・ソウルコア無し
    s.players.p1.hand = [MAGIC_076, MAGIC_RV041]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId })
    assert(s.players.p1.hand.length === 2, `ソウルコア無しでは手札バーストは発動しない（hand=${s.players.p1.hand.length}）`)
    assert(s.players.p1.soulCore?.zone !== "removed", "ソウルコア除外も起きていない")
}

console.log("=== 8. BS38-RV019 Lv2：自分のアタックステップの間、合体スピリットだけ最高Lv ===")
{
    const s = game("rv019")
    setTurn(s, "p1")
    putUnit(s, "p1", SPIRIT_RV019, 3)
    const host = putUnit(s, "p1", DAMAS, 1)
    const solo = putUnit(s, "p1", DAMAS, 1)
    const brave = createInstance(CANNON, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(currentLevel(host).level === 1, `メインステップでは合体していても通常Lv（実際=${currentLevel(host).level}）`)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(currentLevel(host).level === 3, `アタックステップでは合体スピリットが最高Lv3（実際=${currentLevel(host).level}）`)
    assert(currentLevel(solo).level === 1, `合体していないスピリットは通常Lv（実際=${currentLevel(solo).level}）`)
}

console.log("=== 9. BS38-RV020 Lv2：相手のアタックステップ、コスト4以下の相手のスピリットはアタックできない ===")
{
    for (const lv2 of [true, false]) {
        const s = game(lv2 ? "rv020_lv2" : "rv020_lv1")
        setTurn(s, "p1")
        putUnit(s, "p2", SPIRIT_RV020, lv2 ? 4 : 1)
        const small = putUnit(s, "p1", COST4, 1)
        const big = putUnit(s, "p1", DAMAS, 1)
        handleAction(s, "p1", { type: "nextPhase" })
        const errSmall = handleAction(s, "p1", { type: "attack", instanceId: small.instanceId })
        if (lv2) {
            assert(errSmall !== null, "Lv2 ならコスト4のスピリットはアタックできない")
            assert(handleAction(s, "p1", { type: "attack", instanceId: big.instanceId }) === null, "コスト5のスピリットはアタックできる")
        } else {
            assert(errSmall === null, "Lv1 ならコスト4のスピリットもアタックできる")
        }
    }
}

console.log("すべてのチェックに合格しました 🎉（part1713）")
