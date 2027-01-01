// smoke パート1877（BS40 u06b：BS40-RV004 / BS40-X06 / BS40-XX01・N2 煌臨元カード自身の効果・F8 selfKourinOrigins）
import {
    answerPayConfirm,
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
import { countEffectCounter } from "../../server/src/logic/EffectModules"

const DESTROAD = "BS40-RV004" // 魔界七将デストロード（紫・コスト5・夜族/呪鬼）
const TITUS = "BS40-X06" // 伝説王者タイタス・エル・グランデ（青・コスト10・闘神/勇傑・《煌臨：青＆コスト8以上》）
const GINGER = "BS40-XX01" // 道化神ギンガー（青・コスト8・道化神）

const JAZZ = "BS40-019" // 魔界騎士ジャズワース（紫・Lv2 アタック時「魔界七将」煌臨元をコストで破棄）
const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1:1/Lv2:3）
const RED0 = "BS01-001" // ゴラドン（赤・コスト0・Lv1:1/Lv2:3）
const BRAVE4 = "BS10-068" // 牙皇ケルベロード（青・コスト4・ブレイヴ）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const COST10 = "BS40-X06" // コスト10（9以下に入らない比較用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DESTROAD).name === "魔界七将デストロード" && getCard(DESTROAD).cost === 5, "BS40-RV004")
    assert(getCard(TITUS).name === "伝説王者タイタス・エル・グランデ" && getCard(TITUS).cost === 10, "BS40-X06")
    assert(getCard(GINGER).name === "道化神ギンガー" && getCard(GINGER).cost === 8, "BS40-XX01")
    assert(getCard(JAZZ).name === "魔界騎士ジャズワース" && getCard(JAZZ).colors[0] === "purple", "BS40-019")
    assert(getCard(RED1).name === "ロクケラトプス" && getCard(RED1).cost === 1, "BS01-002")
    assert(getCard(RED0).name === "ゴラドン" && getCard(RED0).cost === 0, "BS01-001")
    assert(getCard(BRAVE4).type === "brave" && getCard(BRAVE4).cost === 4, "BS10-068")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "BS24-058")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].field.combinedBraves = []
        s.players[pid].deck = Array.from({ length: 45 }, () => RED1)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins: string[] = []) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins.length > 0) inst.kourinOrigins = [...origins]
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

// バトル中のフラッシュで p1 に優先権を渡して use を呼ぶ（part1874 と同じ手本）
function inOwnFlash(s: GameState, use: () => string | null, answerChoices = true): string | null {
    const dummy = putSpirit(s, "p1", RED1, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "p1 が別スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1 に優先権")
    const err = use()
    if (answerChoices) {
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            const ans =
                pc.options !== undefined
                    ? { option: pc.options[0]! }
                    : pc.cardIndices !== undefined
                      ? { cardIndex: pc.cardIndices[0]! }
                      : { instanceId: pc.candidates[0]! }
            assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
        }
    }
    if (!s.pendingChoice) {
        s.battle = null
        s.isFlashTiming = false
        s.flashCount = 0
        s.priorityPlayer = null as never
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== dummy)
        refreshLevelAsOverrides(s)
    }
    return err
}

console.log("=== 1. N2（BS40-XX01-e1）＆ BS40-X06-e1/e2：対話で2枚分を選ぶと20枚破棄（Q6459） ===")
{
    const s = game("xx01-countas-yes", true)
    const host = putSpirit(s, "p1", GINGER, 3) // 青・コスト8
    s.players.p1.hand = [TITUS]
    const deckBefore = s.players.p2.deck.length

    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), false)
    assert(err === null, `BS40-X06 が道化神ギンガーに煌臨できる: ${err}`)
    assert(host.cardId === TITUS, "煌臨してタイタス・エル・グランデになった")
    // 1. onKourin の発動確認（optional: true）
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("発動する")), "煌臨時効果の発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選ぶ")
    // 2. 破棄する煌臨元カードを選ぶ（upTo: 3）
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.[0]?.includes("道化神ギンガー")), "道化神ギンガーが候補に出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "道化神ギンガーを選ぶ")
    // 3. 2枚分として扱うかの任意確認（N2）
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("2枚分として扱う")), "2枚分として扱うかの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2枚分として扱う" }) === null, "2枚分として扱うを選ぶ")
    assert(s.pendingChoice === null, "選択がすべて完了")
    assert(s.players.p1.trashCards.includes(GINGER), "道化神ギンガーがトラッシュに破棄された")
    assert(s.players.p2.deck.length === deckBefore - 20, `1枚を2枚分として扱い相手デッキ20枚破棄: ${deckBefore - s.players.p2.deck.length}`)
}

console.log("=== 2. N2（BS40-XX01-e1）：対話で1枚分を選ぶと10枚破棄 ===")
{
    const s = game("xx01-countas-no", true)
    const host = putSpirit(s, "p1", GINGER, 3)
    s.players.p1.hand = [TITUS]
    const deckBefore = s.players.p2.deck.length

    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), false) === null, "煌臨できる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "道化神ギンガーを選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "1枚分として扱う" }) === null, "1枚分として扱うを選ぶ")
    assert(s.players.p2.deck.length === deckBefore - 10, `1枚分を選ぶと10枚破棄: ${deckBefore - s.players.p2.deck.length}`)
}

console.log("=== 3. N2（BS40-XX01-e1）：動かない場面（青でないホスト／コスト破棄） ===")
{
    // 青でないスピリット（紫のジャズワース）の効果で破棄しても2枚分にならない
    const s = game("xx01-nonblue", true)
    const purpleHost = putSpirit(s, "p1", JAZZ, 3, [GINGER])
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", purpleHost, {
        type: "sequence",
        actions: [
            { type: "moveKourinOrigin", source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" }, dest: { to: "trash" } },
            { type: "discard", from: "deck", side: "opponent", count: 10, countCounter: "lastMoved" },
        ],
    })
    assert(s.pendingChoice === null, "青でないホストでは2枚分確認が出ない")
    assert(s.players.p2.deck.length === deckBefore - 10, `1枚分（10枚）だけ破棄: ${deckBefore - s.players.p2.deck.length}`)
}
{
    // 青のスピリットでもコストとしての破棄（pay）では2枚分にならない
    const s = game("xx01-cost", true)
    const blueHost = putSpirit(s, "p1", TITUS, 3, [GINGER])
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", blueHost, {
        type: "pay",
        cost: { type: "moveKourinOrigin", source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" }, dest: { to: "trash" } },
        then: { type: "discard", from: "deck", side: "opponent", count: 10, countCounter: "lastMoved" },
    })
    answerPayConfirm(s, "p1")
    assert(s.pendingChoice === null, "コスト破棄では2枚分確認が出ない")
    assert(s.players.p2.deck.length === deckBefore - 10, `コスト破棄は1枚分（10枚）: ${deckBefore - s.players.p2.deck.length}`)
}

console.log("=== 4. BS40-X06-e1/e2：煌臨条件不成立・3枚上限・0枚終了 ===")
{
    // 動かない：相手のアタックステップ・青以外・コスト7以下には煌臨できない
    const s = game("x06-kourin-fail")
    const red8 = putSpirit(s, "p1", JAZZ, 2) // 紫・コスト6
    s.players.p1.hand = [TITUS]
    const err1 = inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red8.instanceId }))
    assert(err1 !== null, "青＆コスト8未満には煌臨できない")
}
{
    // 4枚あっても3枚まで（30枚破棄）
    const s = game("x06-upto3-cap")
    const titus = putSpirit(s, "p1", TITUS, 3, [RED1, RED0, RED1, RED0])
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", titus, {
        type: "sequence",
        actions: [
            { type: "moveKourinOrigin", source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "upTo", count: 3 }, position: "choose" }, dest: { to: "trash" } },
            { type: "discard", from: "deck", side: "opponent", count: 10, countCounter: "lastMoved" },
        ],
    })
    assert((titus.kourinOrigins?.length ?? 0) === 1, `4枚あっても3枚まで破棄し1枚残る: ${titus.kourinOrigins?.length}`)
    assert(s.players.p2.deck.length === deckBefore - 30, `3枚破棄で30枚破棄: ${deckBefore - s.players.p2.deck.length}`)
}
{
    // 対話で0枚のまま「これで決める」（skip）を選ぶと0枚破棄
    const s = game("x06-upto3-skip", true)
    const host = putSpirit(s, "p1", GINGER, 3)
    s.players.p1.hand = [TITUS]
    const deckBefore = s.players.p2.deck.length
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), false) === null, "煌臨できる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "0枚で決定（skip）")
    assert(s.players.p2.deck.length === deckBefore, `0枚破棄ならデッキ破棄も0枚: ${deckBefore - s.players.p2.deck.length}`)
    assert(host.kourinOrigins?.length === 1, "煌臨元は残る")
}

console.log("=== 5. N2（BS40-RV004-e1）：ホスト効果・コスト破棄で派生発動／離場・別個体効果では不発 ===")
{
    // 動く（ホスト効果での破棄）：X06 の煌臨時効果でデストロードを破棄 → 10枚破棄の後に派生で相手コア1個をボイドへ
    const s = game("rv004-host-effect")
    const titus = putSpirit(s, "p1", TITUS, 3, [DESTROAD])
    const opp = putSpirit(s, "p2", ULT4, 3) // アルティメットも対象
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", titus, {
        type: "sequence",
        actions: [
            { type: "moveKourinOrigin", source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "upTo", count: 3 }, position: "choose" }, dest: { to: "trash" } },
            { type: "discard", from: "deck", side: "opponent", count: 10, countCounter: "lastMoved" },
        ],
    })
    assert(s.players.p2.deck.length === deckBefore - 10, "元の効果（10枚破棄）が先に解決")
    assert(opp.cores === 2, `派生で相手アルティメットのコア1個がボイドへ: ${opp.cores}`)
}
{
    // 動く（ホスト効果のコストとしての破棄）：BS40-019 のアタック時 pay コストで破棄 → 前段1＋後段2＋派生1＝4個減る
    const s = game("rv004-host-cost")
    const jazz = putSpirit(s, "p1", JAZZ, 2, [DESTROAD]) // Lv2
    const opp = putSpirit(s, "p2", RED0, 5)
    assert(handleAction(s, "p1", { type: "attack", instanceId: jazz.instanceId }) === null, "ジャズワースがアタック")
    assert(s.players.p1.trashCards.includes(DESTROAD), "デストロードがコストで破棄された")
    assert(opp.cores === 1, `前段1＋後段2＋派生1で5→1: ${opp.cores}`)
}
{
    // 動かない（ホストが場を離れて一緒にトラッシュへ行くとき）
    const s = game("rv004-leave-field")
    const host = putSpirit(s, "p1", TITUS, 2, [DESTROAD])
    const opp = putSpirit(s, "p2", RED0, 3)
    destroySpirit(s, "p1", host.instanceId, "destroy")
    assert(s.players.p1.trashCards.includes(DESTROAD), "デストロードも一緒にトラッシュへ")
    assert(opp.cores === 3, `場を離れる同行では発揮しない: ${opp.cores}`)
}
{
    // 動かない（別のスピリットの効果で破棄されたとき）
    const s = game("rv004-other-spirit")
    const host = putSpirit(s, "p1", TITUS, 2, [DESTROAD])
    const other = putSpirit(s, "p1", RED1, 2)
    const opp = putSpirit(s, "p2", RED0, 3)
    resolveAction(s, "p1", other, {
        type: "moveKourinOrigin",
        source: { from: "kourinOrigin", host: "ownAll", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
        dest: { to: "trash" },
    })
    assert(s.players.p1.trashCards.includes(DESTROAD) && host.kourinOrigins === undefined, "別スピリットの効果で破棄された")
    assert(opp.cores === 3, `ホスト以外の効果では発揮しない: ${opp.cores}`)
}

console.log("=== 6. F8（selfKourinOrigins）＆ BS40-X06-e3：煌臨元枚数ぶんコスト9以下破壊 ===")
{
    // F8 カウンタの絞り込み確認
    const s = game("f8-counter")
    const host = putSpirit(s, "p1", TITUS, 3, [GINGER, DESTROAD, RED1])
    assert(countEffectCounter(s, "p1", "p2", host, { selfKourinOrigins: {} }) === 3, "絞り込み無しは全3枚")
    assert(countEffectCounter(s, "p1", "p2", host, { selfKourinOrigins: { color: "blue" } }) === 1, "青で絞ると1枚")
    assert(countEffectCounter(s, "p1", "p2", host, { selfKourinOrigins: { nameIncludes: "魔界七将" } }) === 1, "名前で絞ると1枚")
    assert(countEffectCounter(s, "p1", "p2", null, { selfKourinOrigins: {} }) === 0, "self=null は0")
}
{
    // 動く：【煌臨中】Lv2 タイタス（煌臨元2枚）のアタック時 → コスト9以下2体破壊、コスト10は残る
    const s = game("x06-e3-works")
    const titus = putSpirit(s, "p1", TITUS, 2, [RED1, RED0]) // Lv2
    const opp1 = putSpirit(s, "p2", RED1, 1) // コスト1
    const opp2 = putSpirit(s, "p2", ULT4, 3) // コスト4 アルティメット
    const oppBig = putSpirit(s, "p2", COST10, 1) // コスト10
    assert(handleAction(s, "p1", { type: "attack", instanceId: titus.instanceId }) === null, "タイタスがアタック")
    assert(!s.players.p2.field.spirits.includes(opp1), "コスト1スピリットが破壊された")
    assert(!s.players.p2.field.ultimates.includes(opp2), "コスト4アルティメットが破壊された")
    assert(s.players.p2.field.spirits.includes(oppBig), "コスト10は破壊されない")
}
{
    // 動かない：煌臨元0枚（【煌臨中】でない）では発揮しない
    const s = game("x06-e3-no-kourin")
    const titus = putSpirit(s, "p1", TITUS, 2) // 煌臨元なし
    const opp1 = putSpirit(s, "p2", RED1, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: titus.instanceId }) === null, "タイタスがアタック")
    assert(s.players.p2.field.spirits.includes(opp1), "【煌臨中】でなければ破壊しない")
}

console.log("=== 7. BS40-RV004-e2/e3/e4（召喚時ドロー・アタック/ブロック時Lv2全破壊＋ボイドコア） ===")
{
    // e2: 召喚時1ドロー
    const s = game("rv004-e2")
    s.phase = "main"
    s.players.p1.hand = [DESTROAD]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "デストロードを召喚")
    assert(s.players.p1.hand.length === handBefore, "手札から1枚出して1枚ドローで同数")
}
{
    // e3: Lv2 アタック時 → 相手のLv2スピリットすべて破壊し、破壊した体数ぶんボイドからコアを自身へ
    const s = game("rv004-e3")
    const dest = putSpirit(s, "p1", DESTROAD, 3) // Lv2
    const lv2a = putSpirit(s, "p2", RED1, 2) // Lv2（BS01-002 は2個でLv2）
    const lv2b = putSpirit(s, "p2", RED0, 3) // Lv2（BS01-001 は3個でLv2）
    const lv1 = putSpirit(s, "p2", RED1, 1) // Lv1（残る）
    const lv3 = putSpirit(s, "p2", RED1, 3) // Lv3（残る）
    const ult = putSpirit(s, "p2", ULT4, 3) // アルティメット（対象外）
    assert(handleAction(s, "p1", { type: "attack", instanceId: dest.instanceId }) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(lv2a) && !s.players.p2.field.spirits.includes(lv2b), "Lv2相手スピリット2体が破壊された")
    assert(s.players.p2.field.spirits.includes(lv1) && s.players.p2.field.spirits.includes(lv3) && s.players.p2.field.ultimates.includes(ult), "Lv1・Lv3とアルティメットは残る")
    assert(dest.cores === 5, `2体破壊でボイドから2個乗り3→5: ${dest.cores}`)
}
{
    // e4: Lv2 ブロック時 → 相手のLv2スピリットすべて破壊＋ボイドからコア
    const s = game("rv004-e4")
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", RED1, 2) // Lv2
    const otherLv2 = putSpirit(s, "p2", RED0, 3) // Lv2
    const dest = putSpirit(s, "p1", DESTROAD, 3) // Lv2
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "p2がアタック")
    closeFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: dest.instanceId }) === null, "デストロードでブロック")
    assert(!s.players.p2.field.spirits.includes(atk) && !s.players.p2.field.spirits.includes(otherLv2), "ブロック時効果でLv2が2体破壊された")
    assert(dest.cores === 5, `2体破壊でボイドから2個乗り3→5: ${dest.cores}`)
}

console.log("=== 8. BS40-XX01-e2（召喚時：ブレイヴのコスト無視でコスト7以下全破壊＋1体につき2枚破棄） ===")
{
    const s = game("xx01-e2")
    s.phase = "main"
    s.players.p1.hand = [GINGER]
    // コスト5のスピリットにコスト4ブレイヴ合体（合計9だがブレイヴ無視で5<=7なので破壊される）
    const host = putSpirit(s, "p2", DESTROAD, 1)
    const brave = createInstance(BRAVE4, s.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p2.field.combinedBraves.push(brave)
    const ult = putSpirit(s, "p2", ULT4, 3) // コスト4アルティメット（破壊される）
    const big = putSpirit(s, "p2", COST10, 1) // コスト10（残る）
    refreshLevelAsOverrides(s)
    const deckBefore = s.players.p2.deck.length

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "道化神ギンガーを召喚")
    assert(!s.players.p2.field.spirits.includes(host), "合体スピリット（本体コスト5）がブレイヴコスト無視で破壊された")
    assert(!s.players.p2.field.ultimates.includes(ult), "コスト4アルティメットが破壊された")
    assert(s.players.p2.field.spirits.includes(big), "コスト10は残る")
    assert(s.players.p2.deck.length === deckBefore - 4, `2体破壊で相手デッキ4枚破棄: ${deckBefore - s.players.p2.deck.length}`)
}

console.log("part1877 OK ✅")
