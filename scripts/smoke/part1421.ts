// smoke パート1421（BS33 u09：N5 分身の表返しと行き先／F20 自分のデッキの上を見る私的な action／077 同時指定）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroyTargetsBatch,
    enableSoulCore,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { removeCores } from "../../server/src/logic/removal"

const YUKINOJOU = "BS33-026" // 忠臣ユキノジョウ（緑・スピリット・コスト4・家臣/剣獣）
const YOROIZUMO = "BS33-028" // 鎧風魔ヨロイズモ（緑・スピリット・コスト5）
const THOUSAND = "BS33-064" // No.12 サウザンドリーフ（緑・ネクサス・コスト3）
const KUCHIYOSE = "BS33-076" // 口寄之術（緑・マジック・コスト1・フラッシュ）
const SENPU = "BS33-077" // 獣牙旋風刃（緑・マジック・コスト3・フラッシュ）
const HYAKUDE = "BS33-023" // 甲蛾忍ヒャクデ（緑・スピリット・コスト3。023-2 selfSummonedFrom:"deck" でブロックされない）
const HYOKUTSU = "BS19-088" // 獣の氷窟（ネクサス。Lv2 相手のスピリット/マジックの効果で相手の手札が増えたとき1枚ドロー）
const BUNSHIN = "BS22-T001" // 分身スピリットの仮カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const MAGIC = "BS01-121" // フレイムダンス（赤・マジック・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YUKINOJOU).name === "忠臣ユキノジョウ" && getCard(YUKINOJOU).family.includes("家臣"), "BS33-026は忠臣ユキノジョウ")
    assert(getCard(YOROIZUMO).name === "鎧風魔ヨロイズモ" && getCard(YOROIZUMO).type === "spirit", "BS33-028は鎧風魔ヨロイズモ")
    assert(getCard(THOUSAND).name === "No.12 サウザンドリーフ" && getCard(THOUSAND).type === "nexus", "BS33-064はNo.12 サウザンドリーフ")
    assert(getCard(KUCHIYOSE).name === "口寄之術" && getCard(KUCHIYOSE).type === "magic", "BS33-076は口寄之術")
    assert(getCard(SENPU).name === "獣牙旋風刃" && getCard(SENPU).type === "magic", "BS33-077は獣牙旋風刃")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはスピリット")
    assert(getCard(MAGIC).name === "フレイムダンス" && getCard(MAGIC).type === "magic", "MAGICはマジック")
    assert(getCard(HYAKUDE).name === "甲蛾忍ヒャクデ" && getCard(HYAKUDE).type === "spirit", "BS33-023は甲蛾忍ヒャクデ")
    assert(getCard(HYOKUTSU).name === "獣の氷窟" && getCard(HYOKUTSU).type === "nexus", "BS19-088は獣の氷窟")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putBunshin(s: GameState, pid: PlayerId, original: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(BUNSHIN, s.turn, cores)
    inst.bunshinOf = original
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N5 076-1 動く：スピリットカードを表にすると無償召喚され、ソウルコアはリザーブへ戻る ===")
{
    const s = game("flip-spirit")
    enableSoulCore(s)
    const bunshin = putBunshin(s, "p1", VANILLA, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: bunshin.instanceId }) // コア3（ソウルコア含む）
    s.players.p1.hand = [KUCHIYOSE]
    const reserveBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "口寄之術を使える")
    assert(!s.players.p1.field.spirits.some((sp) => sp.bunshinOf !== undefined), "分身スピリットの個体は場を離れる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA && !sp.isRested), "表のスピリットが回復状態で召喚される")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに戻る")
    // 分身のコア3個が戻り、召喚の維持コア1個を置く（マジックのコスト1も払っている）
    assert(s.players.p1.reserve === reserveBefore - 1 + 3 - 1, `リザーブはコスト1・戻り3・維持1で差し引き+1 (${reserveBefore} -> ${s.players.p1.reserve})`)
}

console.log("=== 2. N5 076-1 動かない：マジックカードは破棄／分身がいなければ使用できない ===")
{
    const s = game("flip-magic")
    putBunshin(s, "p1", MAGIC, 1)
    s.players.p1.hand = [KUCHIYOSE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "口寄之術を使える")
    assert(s.players.p1.trashCards.includes(MAGIC), "表のマジックカードは破棄される")
    assert(s.players.p1.field.spirits.length === 0, "召喚はされない")

    const s2 = game("flip-none")
    put(s2, "p1", VANILLA, 1)
    putBunshin(s2, "p2", VANILLA, 1) // 相手の分身は選べない
    s2.players.p1.hand = [KUCHIYOSE]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "自分の分身がいなければ使用できない")
}

console.log("=== 3. N5 028-2 動く：Lv2でソウルコアを乗せた間、破壊された分身2体の元のカードが手札へ ===")
{
    const s = game("bunshin-hand")
    enableSoulCore(s)
    const yoro = put(s, "p1", YOROIZUMO, 3) // Lv2
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yoro.instanceId })
    const b1 = putBunshin(s, "p1", VANILLA, 1)
    const b2 = putBunshin(s, "p1", MAGIC, 2)
    s.players.p1.hand = []
    const reserveBefore = s.players.p1.reserve
    destroyTargetsBatch(s, "p2", [
        { pid: "p1", instanceId: b1.instanceId },
        { pid: "p1", instanceId: b2.instanceId },
    ], { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(VANILLA) && s.players.p1.hand.includes(MAGIC), "元のカード2枚が手札に加わる")
    assert(!s.players.p1.trashCards.includes(VANILLA) && !s.players.p1.trashCards.includes(MAGIC), "トラッシュへは行かない")
    assert(s.players.p1.reserve === reserveBefore + 3, `分身のコア3個はリザーブへ戻る (${reserveBefore} -> ${s.players.p1.reserve})`)
}

console.log("=== 4. N5 028-2 動かない：Lv1／ソウルコアが別の個体ではトラッシュへ ===")
{
    const s = game("bunshin-trash-lv1")
    enableSoulCore(s)
    const yoro = put(s, "p1", YOROIZUMO, 1) // Lv1
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yoro.instanceId })
    const b = putBunshin(s, "p1", VANILLA, 1)
    s.players.p1.hand = []
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: b.instanceId }], { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.hand.length === 0, "Lv1では元のカードはトラッシュへ")

    const s2 = game("bunshin-trash-soul-elsewhere")
    enableSoulCore(s2)
    put(s2, "p1", YOROIZUMO, 3) // Lv2だがソウルコアはリザーブ
    const b2 = putBunshin(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = []
    destroyTargetsBatch(s2, "p2", [{ pid: "p1", instanceId: b2.instanceId }], { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.trashCards.includes(VANILLA) && s2.players.p1.hand.length === 0, "ソウルコアが乗っていなければトラッシュへ")
}

console.log("=== 5. F20 064-1 動く：上2枚を自分だけが見て1枚を下へ、相手には内容が見えない ===")
{
    const s = game("peek-own", true)
    const nexus = createInstance(THOUSAND, s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.deck = [VANILLA, MAGIC, YUKINOJOU, ...Array.from({ length: 37 }, () => VANILLA)]
    s.phase = "main"
    fireStepTriggers(s, "main")
    // 任意効果の確認（発動する）
    assert(s.pendingChoice?.pid === "p1", "メインステップ開始時に確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice?.cardZone === "deck", "デッキの上から選ぶ選択待ちになる")
    const mine = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice
    const theirs = viewFor(s, { kind: "player", pid: "p2" }).pendingChoice
    assert(JSON.stringify(mine?.cardIds) === JSON.stringify([VANILLA, MAGIC]), "自分には上2枚の内容が見える")
    assert(theirs?.cardIds === undefined && !JSON.stringify(theirs).includes(MAGIC), "相手には内容が見えない")
    // 2枚目（マジック）をデッキの下へ
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    // 続けて下へ置くか聞かれるのでスキップ
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "選択が終わる")
    assert(s.players.p1.deck[0] === VANILLA && s.players.p1.deck[1] === YUKINOJOU, "残り1枚が上に戻る")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === MAGIC, "選んだ1枚がデッキの下へ行く")
}

console.log("=== 6. F20 064-1 動かない：見ないことを選べばデッキは動かない ===")
{
    const s = game("peek-decline", true)
    const nexus = createInstance(THOUSAND, s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.deck = [VANILLA, MAGIC, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "main"
    fireStepTriggers(s, "main")
    assert(s.pendingChoice?.pid === "p1", "確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "断れば選択待ちは残らない")
    assert(s.players.p1.deck[0] === VANILLA && s.players.p1.deck[1] === MAGIC, "デッキの順番は変わらない")
}

console.log("=== 7. 064-2 ソウルコアがフィールドにあるとき「術」のマジックすべてが手札へ ===")
{
    const s = game("thousand-end")
    enableSoulCore(s)
    const nexus = createInstance(THOUSAND, s.turn, 2) // Lv2
    s.players.p1.field.nexuses.push(nexus)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nexus.instanceId })
    s.players.p1.trashCards = [KUCHIYOSE, KUCHIYOSE, MAGIC, VANILLA]
    s.players.p1.hand = []
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.filter((id) => id === KUCHIYOSE).length === 2, "「術」と入っているマジック2枚が手札に戻る")
    assert(s.players.p1.trashCards.includes(MAGIC) && s.players.p1.trashCards.includes(VANILLA), "「術」の無いマジックとスピリットは戻らない")
}

console.log("=== 8. 026-1 相手の効果では家臣のコアが4個で止まる ===")
{
    const s = game("cores-protected")
    put(s, "p1", YUKINOJOU, 1)
    const ally = put(s, "p1", YUKINOJOU, 5)
    const removed = removeCores(s, "p1", ally, 5, { kind: "effect", actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removed === 1 && ally.cores === 4, `相手の効果では4個で止まる (removed=${removed}, cores=${ally.cores})`)
    const removedOwn = removeCores(s, "p1", ally, 5, { kind: "effect", actorPid: "p1", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "area" })
    assert(removedOwn === 4 && ally.cores === 0, `自分の効果では3個以下にできる (removed=${removedOwn}, cores=${ally.cores})`)
}

console.log("=== 9. 077 同時指定：ソウルコア支払いで疲労と付与の対象を先に全部決める ===")
{
    const s = game("senpu-soul", true)
    enableSoulCore(s)
    const ally = put(s, "p1", YUKINOJOU, 1) // 家臣
    const enemy = put(s, "p2", VANILLA, 1)
    const enemy2 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SENPU]
    // コスト3をソウルコア含むリザーブから払う（リザーブ10のうち1個がソウルコア）
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "獣牙旋風刃をソウルコアで使える")
    // 対象選択：相手スピリット→自分の家臣、の順に全部決めてから適用される
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        const pick = pc.candidates.includes(enemy.instanceId) ? enemy.instanceId : pc.candidates.includes(ally.instanceId) ? ally.instanceId : pc.candidates[0]
        if (pick === undefined) break
        handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pick })
    }
    assert(enemy.isRested && !enemy2.isRested, "選んだ相手スピリットだけが疲労する")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはコストとしてトラッシュへ")
    // 付与：家臣がアタックでライフを減らすと、さらにライフのコア1個が相手リザーブへ
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" }) // main -> attack
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    act(s, "p1", { type: "attack", instanceId: ally.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === lifeBefore - 2, `アタックで1＋付与で1、ライフが2減る (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.reserve === reserveBefore + 2, `減ったライフのコア2個が相手リザーブへ (${reserveBefore} -> ${s.players.p2.reserve})`)
}

console.log("=== 10. 077 動かない：ソウルコアを使わなければ付与されない ===")
{
    const s = game("senpu-no-soul")
    enableSoulCore(s)
    put(s, "p1", YUKINOJOU, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SENPU]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "獣牙旋風刃を使える")
    assert(enemy.isRested, "相手スピリットは疲労する")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
    assert((s.timedEffects ?? []).length === 0, "期間つき付与は置かれない")
}


console.log("=== 11. 076-1 召喚元：分身を表にして召喚したヒャクデは「デッキから」扱いにならない ===")
{
    const s = game("flip-not-from-deck")
    putBunshin(s, "p1", HYAKUDE, 1)
    s.players.p1.hand = [KUCHIYOSE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "口寄之術を使える")
    const hyakude = s.players.p1.field.spirits.find((sp) => sp.cardId === HYAKUDE)
    assert(hyakude !== undefined, "表のヒャクデが召喚される")
    assert(hyakude?.summonedFrom === "field", `召喚元は field（デッキからオープンではない） (${hyakude?.summonedFrom})`)
    // 023-2「デッキからオープンして召喚されていたら、このターンの間、ブロックされない」は成り立たない
    const unblockable = (s.timedEffects ?? []).some((r) => r.content.some((c) => c.type === "unblockable"))
    assert(!unblockable, "ブロックされない付与は置かれない")
}

console.log("=== 12. 028-2 手札が増えたとき：相手の opponentHandAdded 誘発（獣の氷窟Lv2）が出る ===")
{
    const s = game("bunshin-hand-added-trigger")
    enableSoulCore(s)
    const yoro = put(s, "p1", YOROIZUMO, 3) // Lv2
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: yoro.instanceId })
    const b = putBunshin(s, "p1", VANILLA, 1)
    const nexus = createInstance(HYOKUTSU, s.turn, 1) // Lv2
    s.players.p2.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = []
    s.players.p2.hand = []
    const p2DeckBefore = s.players.p2.deck.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: b.instanceId }], { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(VANILLA), "元のカードが手札に加わる")
    // 028（自分のスピリットの効果）で手札が増えたので、相手の獣の氷窟Lv2が1枚ドローする
    assert(s.players.p2.hand.length === 1 && s.players.p2.deck.length === p2DeckBefore - 1, `相手の opponentHandAdded 誘発で1枚ドローする (hand=${s.players.p2.hand.length})`)
}

console.log("すべてのチェックに合格しました 🎉（part1421）")
