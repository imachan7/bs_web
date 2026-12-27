// smoke パート2126（S9：openedBy by:"sourceDeckOpen" の dest:"summon"・handAtMost・oncePerTurnByName と BS49-001 / BS51-036 / BS51-044）
// 参照：docs/design/BS49_PLAN_basic.md (001-1), docs/design/BS51_PLAN_basic.md (036, 044), docs/design/BS51_QA.md (Q8071, Q8081)
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TANDAVA = "BS49-001" // 跳古竜ターンダヴァ（赤・スピリット・コスト3・軽減赤2）
const NOTES_PARIA = "BS51-036" // 音獣ノーツパリア（緑・スピリット・コスト4）
const PELEUS = "BS51-044" // アルゴの英雄獣ペーレウス（緑・スピリット・コスト6・剣獣）
const RED_OPENER = "BS44-005" // ゴッドシーカー・アルファレジオン（赤・スピリット・召喚時3枚オープン）
const GREEN_NON_KENJU = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（緑・スピリット・爪鳥・召喚時4枚オープン）
const PAKIRA = "BS44-029" // パキラフォックス（緑・スピリット・剣獣・召喚時5枚オープンし英雄獣を手札へ）
const HERO_BEAST = "BS44-033" // 英雄獣 老将タイガー・ネストール（緑・スピリット・英雄獣）
const RED_MAGIC_OPENER = "BS44-085" // シャーマニックドロー（赤・マジック・メイン2ドロー→3枚オープン）
const OPP_SUMMON_REACT = "BS18-064" // 黄昏のキャメロット城（紫・ネクサス・相手メインの相手スピリット召喚時に3枚破棄）
const BURST_SHIELD = "SD06-016" // 絶甲氷盾（白・マジック・ライフ減少後バースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TANDAVA).name === "跳古竜ターンダヴァ" && getCard(TANDAVA).cost === 3, "BS49-001確認")
    assert(getCard(NOTES_PARIA).name === "音獣ノーツパリア" && getCard(NOTES_PARIA).colors.includes("green"), "BS51-036確認")
    assert(getCard(PELEUS).name === "アルゴの英雄獣ペーレウス" && getCard(PELEUS).family.includes("剣獣"), "BS51-044確認")
    assert(getCard(RED_OPENER).name === "ゴッドシーカー・アルファレジオン" && getCard(RED_OPENER).colors.includes("red"), "BS44-005確認")
    assert(getCard(GREEN_NON_KENJU).name === "ゴッドシーカー 天空鳥キジバトゥーラ" && !getCard(GREEN_NON_KENJU).family.includes("剣獣"), "BS47-029確認")
    assert(getCard(PAKIRA).name === "パキラフォックス" && getCard(PAKIRA).family.includes("剣獣"), "BS44-029確認")
    assert(getCard(HERO_BEAST).name === "英雄獣 老将タイガー・ネストール", "BS44-033確認")
    assert(getCard(RED_MAGIC_OPENER).name === "シャーマニックドロー" && getCard(RED_MAGIC_OPENER).type === "magic", "BS44-085確認")
    assert(getCard(OPP_SUMMON_REACT).name === "黄昏のキャメロット城" && getCard(OPP_SUMMON_REACT).type === "nexus", "BS18-064確認")
    assert(getCard(BURST_SHIELD).name === "絶甲氷盾", "SD06-016確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drainNonTargetChoices(s: GameState): void {
    for (let guard = 0; guard < 20 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] }) === null, "順番選択")
        } else if (pc.effectCostPay) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "コスト支払い")
        } else if (pc.kind === "option" && pc.options?.includes("発動する")) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        } else {
            break
        }
    }
}

console.log("=== 1a. BS49-001: 赤スピリットのオープンで対話召喚＋相手「召喚されたとき」誘発 ===")
{
    const s = game("s9-1a", true)
    const opener = putSpirit(s, "p1", RED_OPENER, 1) // 赤シンボル1 → BS49-001(コスト3軽減赤2)は実効コスト2＋維持1＝計3コア
    putNexus(s, "p2", OPP_SUMMON_REACT, 0)
    s.players.p1.reserve = 5
    s.players.p1.deck.unshift(VANILLA, VANILLA, TANDAVA)
    const p2DeckBefore = s.players.p2.deck.length

    fireSummonTrigger(s, "p1", opener)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発動する") === true, "1a: オープン効果の発動確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1a: 発動する")

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("コストを支払って召喚する") === true, "1a: 召喚確認が出る")
    assert(s.pendingChoice?.options?.includes("召喚しない") === true, "1a: 召喚しない選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "コストを支払って召喚する" }) === null, "1a: 召喚する選択")

    assert(s.pendingChoice?.effectCostPay?.need === 2, `1a: 軽減後コスト2の支払い待ち (got ${s.pendingChoice?.effectCostPay?.need})`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1a: Lv1支払い")
    drainNonTargetChoices(s)

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TANDAVA), "1a: BS49-001が場に召喚された")
    assert(s.players.p1.reserve === 2, `1a: リザーブ5→2（コスト2＋維持1） (got ${s.players.p1.reserve})`)
    assert(s.players.p2.deck.length === p2DeckBefore - 3, "1a: 相手の「召喚されたとき」(黄昏のキャメロット城)が誘発した")
    assert(s.revealedCards === undefined, "1a: 公開ゾーンが片付いている")
}

console.log("=== 1b. BS49-001: 対話で「召喚しない」を選べる ===")
{
    const s = game("s9-1b", true)
    const opener = putSpirit(s, "p1", RED_OPENER, 1)
    s.players.p1.deck.unshift(VANILLA, VANILLA, TANDAVA)

    fireSummonTrigger(s, "p1", opener)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1b: 発動する")
    assert(s.pendingChoice?.options?.includes("召喚しない") === true, "1b: 召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "1b: 召喚しない")
    drainNonTargetChoices(s)

    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TANDAVA), "1b: 召喚しないを選んだので場に出ていない")
    assert(s.players.p1.deck.includes(TANDAVA), "1b: デッキ下へ戻った")
}

console.log("=== 1c. BS49-001: 同じターンの2回目は選べない（oncePerTurnByName） ===")
{
    const s = game("s9-1c", true)
    const opener1 = putSpirit(s, "p1", RED_OPENER, 1)
    const opener2 = putSpirit(s, "p1", RED_OPENER, 1)
    s.players.p1.deck.unshift(VANILLA, VANILLA, TANDAVA, VANILLA, VANILLA, TANDAVA)

    // 1回目：召喚する
    fireSummonTrigger(s, "p1", opener1)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1c: 1回目発動")
    assert(s.pendingChoice?.options?.includes("コストを支払って召喚する") === true, "1c: 1回目は選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "コストを支払って召喚する" }) === null, "1c: 1回目召喚選択")
    drainNonTargetChoices(s)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === TANDAVA).length === 1, "1c: 1回目は召喚された")

    // 2回目：同じターンなので選択肢が出ない
    fireSummonTrigger(s, "p1", opener2)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1c: 2回目発動")
    assert(s.pendingChoice?.options?.includes("コストを支払って召喚する") !== true, "1c: 2回目は選択肢が出ない")
    drainNonTargetChoices(s)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === TANDAVA).length === 1, "1c: 2回目は召喚されない")
}

console.log("=== 1d/1e/1f. BS49-001: 発生源の色違い・種類違い・コア不足では選べない ===")
{
    // 1d: 緑スピリットの効果
    const s1 = game("s9-1d", true)
    const greenOpener = putSpirit(s1, "p1", GREEN_NON_KENJU, 1)
    s1.players.p1.deck.unshift(VANILLA, VANILLA, VANILLA, TANDAVA)
    fireSummonTrigger(s1, "p1", greenOpener)
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1d: 発動")
    assert(s1.pendingChoice?.options?.includes("コストを支払って召喚する") !== true, "1d: 緑スピリットでは選べない")
    drainNonTargetChoices(s1)
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === TANDAVA), "1d: 召喚されない")

    // 1e: 赤マジックの効果（シャーマニックドロー：2ドロー後3枚オープン）
    const s2 = game("s9-1e", true)
    s2.players.p1.hand.push(RED_MAGIC_OPENER)
    s2.players.p1.deck.unshift(VANILLA, VANILLA, TANDAVA, VANILLA, VANILLA)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "1e: シャーマニックドロー使用")
    drainNonTargetChoices(s2)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === TANDAVA), "1e: 赤マジックでは召喚されない")

    // 1f: コア不足（赤シンボル1→コスト2＋維持1＝計3必要、リザーブ1＋場1＝計2コア）
    const s3 = game("s9-1f", true)
    const opener = putSpirit(s3, "p1", RED_OPENER, 1)
    s3.players.p1.reserve = 1
    s3.players.p1.deck.unshift(VANILLA, VANILLA, TANDAVA)
    fireSummonTrigger(s3, "p1", opener)
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1f: 発動")
    assert(s3.pendingChoice?.options?.includes("コストを支払って召喚する") !== true, "1f: コア不足では選べない")
    drainNonTargetChoices(s3)
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === TANDAVA), "1f: コア不足で召喚されない")
}

console.log("=== 2a/2b/2c. BS51-036: handAtMost（Q8071：オープン時点の手札枚数で判定）・手札6枚・色違い ===")
{
    // 2a: Q8071 — 手札4枚で3枚同時にオープンされたら3枚とも手札に加えられる
    const s1 = game("s9-2a", true)
    const greenOpener = putSpirit(s1, "p1", GREEN_NON_KENJU, 1)
    s1.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    s1.players.p1.deck.unshift(NOTES_PARIA, NOTES_PARIA, NOTES_PARIA, VANILLA)
    fireSummonTrigger(s1, "p1", greenOpener)
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2a: 発動")
    for (let i = 0; i < 3; i++) {
        assert(s1.pendingChoice?.options?.includes("手札に加える") === true, `2a(Q8071): ${i + 1}枚目の確認が出る`)
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, `2a(Q8071): ${i + 1}枚目を加える`)
    }
    drainNonTargetChoices(s1)
    assert(s1.players.p1.hand.filter((c) => c === NOTES_PARIA).length === 3, "2a(Q8071): 3枚すべて手札に加わった")

    // 2b: オープン時点で手札6枚なら加えられない
    const s2 = game("s9-2b", true)
    const greenOpener2 = putSpirit(s2, "p1", GREEN_NON_KENJU, 1)
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚
    s2.players.p1.deck.unshift(NOTES_PARIA, VANILLA, VANILLA, VANILLA)
    fireSummonTrigger(s2, "p1", greenOpener2)
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2b: 発動")
    assert(s2.pendingChoice?.options?.includes("手札に加える") !== true, "2b: 手札6枚では選択肢が出ない")
    drainNonTargetChoices(s2)
    assert(!s2.players.p1.hand.includes(NOTES_PARIA), "2b: 手札6枚では加わらない")

    // 2c: 赤スピリットの効果では加えられない
    const s3 = game("s9-2c", true)
    const redOpener = putSpirit(s3, "p1", RED_OPENER, 1)
    s3.players.p1.hand = [VANILLA]
    s3.players.p1.deck.unshift(NOTES_PARIA, VANILLA, VANILLA)
    fireSummonTrigger(s3, "p1", redOpener)
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2c: 発動")
    assert(s3.pendingChoice?.options?.includes("手札に加える") !== true, "2c: 赤スピリットでは選べない")
    drainNonTargetChoices(s3)
    assert(!s3.players.p1.hand.includes(NOTES_PARIA), "2c: 赤スピリットでは加わらない")
}

console.log("=== 2d/2e. BS51-036: 第2節(手札から1コスト召喚でライフ保護)＋第3節(相手アタックステップのライフ保護) ===")
{
    // 2d: 相手の効果で自分のライフが減るとき、手札のBS51-036を1コスト支払って召喚しライフが減らない
    const s1 = game("s9-2d", false)
    s1.turnPlayer = "p2"
    s1.phase = "main"
    s1.players.p1.life = 5
    s1.players.p1.reserve = 5
    s1.players.p1.hand = [NOTES_PARIA]
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", oppSp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s1.players.p1.life === 5, `2d: BS51-036-e2でライフが減らない (got ${s1.players.p1.life})`)
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === NOTES_PARIA), "2d: BS51-036が場に召喚された")

    // 2e: 相手のアタックステップ中、場のBS51-036により相手の効果でライフが減らない
    const s2 = game("s9-2e", false)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.players.p1.life = 5
    putSpirit(s2, "p1", NOTES_PARIA, 1)
    const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSp2, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p1.life === 5, `2e: BS51-036-e3で相手アタックステップ中の効果ライフ減少を防ぐ (got ${s2.players.p1.life})`)
}

console.log("=== 3a. BS51-044: Q8081 — 剣獣スピリット(パキラフォックス)で他カード手札回収と同時に1コスト召喚 ===")
{
    const s = game("s9-3a", true)
    const pakira = putSpirit(s, "p1", PAKIRA, 1)
    s.players.p1.hand = [VANILLA] // パキラフォックス条件：手札3枚以下
    s.players.p1.reserve = 5
    // デッキ上5枚：BS51-044（英雄獣＋openedBy）、BS44-033（英雄獣）、バニラ3枚
    s.players.p1.deck.unshift(PELEUS, HERO_BEAST, VANILLA, VANILLA, VANILLA)
    const totalBefore = s.players.p1.deck.length + s.players.p1.hand.length + s.players.p1.field.spirits.length

    fireSummonTrigger(s, "p1", pakira, false, ["BS44-029-e1b"])
    assert(s.pendingChoice?.options?.includes("発動する") === true, "3a: パキラフォックス発動確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3a: 発動")

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("1コスト支払って召喚する") === true, "3a: 1コスト召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "1コスト支払って召喚する" }) === null, "3a: 1コスト召喚選択")

    assert(s.pendingChoice?.effectCostPay?.need === 1, `3a: 固定1コストの支払い待ち (got ${s.pendingChoice?.effectCostPay?.need})`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "3a: Lv1支払い")
    drainNonTargetChoices(s)

    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PELEUS), "3a(Q8081): BS51-044が召喚された")
    assert(!s.players.p1.hand.includes(PELEUS), "3a(Q8081): BS51-044が手札に重複していない")
    assert(s.players.p1.hand.includes(HERO_BEAST), "3a(Q8081): 他の「英雄獣」は手札に加わった")
    assert(s.players.p1.reserve === 3, `3a(Q8081): リザーブ5→3（固定1コスト＋維持1） (got ${s.players.p1.reserve})`)
    assert(s.revealedCards === undefined, "3a(Q8081): 公開ゾーンに取り残し無し")
    const totalAfter = s.players.p1.deck.length + s.players.p1.hand.length + s.players.p1.field.spirits.length
    assert(totalAfter === totalBefore, `3a(Q8081): 総枚数不変 (${totalBefore} → ${totalAfter})`)
}

console.log("=== 3b. BS51-044: 「召喚しない」を選ぶとパキラフォックスの効果で手札に加わる ===")
{
    const s = game("s9-3b", true)
    const pakira = putSpirit(s, "p1", PAKIRA, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p1.deck.unshift(PELEUS, VANILLA, VANILLA, VANILLA, VANILLA)

    fireSummonTrigger(s, "p1", pakira, false, ["BS44-029-e1b"])
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3b: 発動")
    assert(s.pendingChoice?.options?.includes("召喚しない") === true, "3b: 召喚しない選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "3b: 召喚しない")
    drainNonTargetChoices(s)

    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PELEUS), "3b: 召喚されていない")
    assert(s.players.p1.hand.includes(PELEUS), "3b: パキラフォックスの回収で手札に加わった")
}

console.log("=== 3c/3d. BS51-044: 系統「剣獣」以外・コア不足では選べない ===")
{
    // 3c: 緑だが系統「剣獣」でないスピリット（爪鳥）
    const s1 = game("s9-3c", true)
    const nonKenju = putSpirit(s1, "p1", GREEN_NON_KENJU, 1)
    s1.players.p1.deck.unshift(PELEUS, VANILLA, VANILLA, VANILLA)
    fireSummonTrigger(s1, "p1", nonKenju)
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3c: 発動")
    assert(s1.pendingChoice?.options?.includes("1コスト支払って召喚する") !== true, "3c: 剣獣以外では選べない")
    drainNonTargetChoices(s1)
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === PELEUS), "3c: 召喚されない")

    // 3d: コア不足（1コスト＋維持1＝計2必要、リザーブ0かつ場1コアのみ）
    const s2 = game("s9-3d", true)
    const pakira = putSpirit(s2, "p1", PAKIRA, 1)
    s2.players.p1.reserve = 0
    s2.players.p1.hand = [VANILLA]
    s2.players.p1.deck.unshift(PELEUS, VANILLA, VANILLA, VANILLA, VANILLA)
    fireSummonTrigger(s2, "p1", pakira, false, ["BS44-029-e1b"])
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3d: 発動")
    assert(s2.pendingChoice?.options?.includes("1コスト支払って召喚する") !== true, "3d: コア不足では選べない")
    drainNonTargetChoices(s2)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === PELEUS), "3d: コア不足で召喚されない")
}

console.log("=== 3e. BS51-044: 第2節(バースト効果発揮不可)＋第3節(Lv2アタック時疲労させて回復) ===")
{
    const s = game("s9-3e", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const peleus = putSpirit(s, "p1", PELEUS, 3) // Lv2
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST_SHIELD)
    s.players.p2.life = 5

    assert(handleAction(s, "p1", { type: "attack", instanceId: peleus.instanceId }) === null, "3e: アタック")
    assert(oppSp.isRested === true, "3e: BS51-044-e3で相手スピリットを疲労させた")
    assert(peleus.isRested === false, "3e: BS51-044-e3でBS51-044自身が回復した")

    // フラッシュ終了→ライフ減少→相手の絶甲氷盾バーストは発動しても効果発揮できない（アタックステップ終了しない）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3e: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "3e: p1パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "3e: ライフ減少")
    assert(s.players.p2.life === 4, "3e: ライフが1減った")
    assert(s.phase === "attack", "3e: BS51-044-e2により絶甲氷盾のバースト効果が発揮されずアタックステップ継続")
}

console.log("すべてのチェックに合格しました 🎉（part2126）")
