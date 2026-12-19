// smoke パート1535（BSC20_24 u42：BSC24-048〜052、F57 burstDestroyed.nameContains・F58 TargetFilter.notMaxLevel）
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import {
    assert,
    createGame,
    createInstance,
    destroyTargetsBatch,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const LAVA = "BSC24-048" // 溶岩熱線（赤・マジック・コスト5）
const BELIAL_RAY = "BSC24-049" // ベリアルジェノサンダー（紫・マジック・コスト5）
const BALTAN_CLONE = "BSC24-050" // バルタン星人の分身（紫・マジック・コスト6）
const PENCIL = "BSC24-051" // ペンシル爆弾（白・マジック・コスト3）
const SHOCK = "BSC24-052" // 電気ショック（青・マジック・コスト6）
const ELEKING = "BSC24-039" // 宇宙怪獣エレキング（青・スピリット・コスト6）
const TWIN_TAIL = "BSC24-002" // 古代怪獣ツインテール（赤・スピリット・コスト2）
const MAXLV2 = "BS01-001" // ゴラドン（赤・コスト0・最大Lv2・バニラ）
const COST1_LV3 = "BS01-002" // ロクケラトプス（赤・コスト1・最大Lv3・バニラ）
const VIPER = "BS01-038" // スケル・バイパー（紫・コスト4・最大Lv2・召喚時1ドロー）
const COST8_LV3 = "BS01-097" // 飛龍ヴァルキュリウス（白・コスト8・最大Lv3）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LAVA).name === "溶岩熱線" && getCard(LAVA).type === "magic", "BSC24-048は溶岩熱線")
    assert(getCard(BELIAL_RAY).name === "ベリアルジェノサンダー" && getCard(BELIAL_RAY).type === "magic", "BSC24-049はベリアルジェノサンダー")
    assert(getCard(BALTAN_CLONE).name === "バルタン星人の分身" && getCard(BALTAN_CLONE).type === "magic", "BSC24-050はバルタン星人の分身")
    assert(getCard(PENCIL).name === "ペンシル爆弾" && getCard(PENCIL).type === "magic", "BSC24-051はペンシル爆弾")
    assert(getCard(SHOCK).name === "電気ショック" && getCard(SHOCK).type === "magic", "BSC24-052は電気ショック")
    assert(getCard(ELEKING).name === "宇宙怪獣エレキング" && getCard(ELEKING).type === "spirit", "BSC24-039は宇宙怪獣エレキング")
    assert(getCard(TWIN_TAIL).name === "古代怪獣ツインテール" && getCard(TWIN_TAIL).type === "spirit", "BSC24-002は古代怪獣ツインテール")
    assert(getCard(MAXLV2).name === "ゴラドン" && getCard(MAXLV2).levels.length === 2, "BS01-001は最大Lv2")
    assert(getCard(COST1_LV3).name === "ロクケラトプス" && getCard(COST1_LV3).cost === 1, "BS01-002はコスト1")
    assert(getCard(VIPER).name === "スケル・バイパー" && getCard(VIPER).cost === 4, "BS01-038はコスト4")
    assert(getCard(COST8_LV3).name === "飛龍ヴァルキュリウス" && getCard(COST8_LV3).cost === 8 && getCard(COST8_LV3).levels.length === 3, "BS01-097はコスト8・最大Lv3")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "BS01-098はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => COST1_LV3)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST1_LV3)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// テスト中だけ VIPER の名前を一時的に「バルタン星人」入りに差し替える（元は必ず戻す）
function withBaltanName<T>(fn: () => T): T {
    const card = getCard(VIPER) as { name: string }
    const orig = card.name
    card.name = "宇宙忍者バルタン星人（仮）"
    try {
        return fn()
    } finally {
        card.name = orig
    }
}

console.log("=== 1. F57（BSC24-050）：「バルタン星人」含む破壊・同時破壊で代替側（最大3枚召喚・召喚時効果不発） ===")
withBaltanName(() => {
    const s = game("f57-baltan-simul")
    s.players.p1.reserve = 20
    placeBurst(s, "p1", BALTAN_CLONE)
    const baltan = put(s, "p1", VIPER, 1)
    const other = put(s, "p1", COST1_LV3, 1)
    // トラッシュに「バルタン星人」（コスト4・召喚時ドロー）を2枚置く
    s.players.p1.trashCards.push(VIPER, VIPER)
    const handBefore = s.players.p1.hand.length
    // 同時破壊（1体だけ「バルタン星人」を含む）
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: baltan.instanceId },
            { pid: "p1", instanceId: other.instanceId },
        ],
        { sourcePid: "p2", sourceType: "spirit" },
    )
    const summonedBaltans = s.players.p1.field.spirits.filter((sp) => sp.cardId === VIPER)
    assert(summonedBaltans.length === 3, `同時破壊で代替側になりバルタン星人がトラッシュから最大3体召喚される（実際${summonedBaltans.length}体）`)
    assert(s.players.p1.hand.length === handBefore, `召喚時効果のドローは発揮されない（手札${handBefore}→${s.players.p1.hand.length}）`)
})

console.log("=== 2. F57（BSC24-050）：対話あり（interactiveTargets: true）でのバースト発動→選択再開 ===")
withBaltanName(() => {
    const s = game("f57-baltan-interactive", true)
    placeBurst(s, "p1", BALTAN_CLONE)
    const baltan = put(s, "p1", VIPER, 1)
    s.players.p1.trashCards.push(VIPER)
    const handBefore = s.players.p1.hand.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: baltan.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    // 選択待ちを順に答えて再開する（バースト発動確認→任意召喚確認→カード選択→支払確認等）
    let steps = 0
    while (s.pendingChoice && steps < 20) {
        steps++
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(steps > 0 && !s.pendingChoice, `対話の選択待ちを解決して完了した（steps=${steps}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VIPER), "対話再開後にトラッシュのバルタン星人が召喚されている")
    assert(s.players.p1.hand.length === handBefore, "対話経由でも召喚時効果のドローは発揮されない")
})

console.log("=== 3. F57（BSC24-050）：別名破壊・起導・コスト不足では代替側にならない／召喚できない ===")
withBaltanName(() => {
    // 3a. 別名スピリット破壊→通常側（コスト3以下1枚）
    const s1 = game("f57-other-name")
    placeBurst(s1, "p1", BALTAN_CLONE)
    const victim = put(s1, "p1", COST1_LV3, 1)
    s1.players.p1.trashCards.push(VIPER) // コスト4なので通常側では選べない
    destroyTargetsBatch(s1, "p2", [{ pid: "p1", instanceId: victim.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === VIPER), "別名破壊ではコスト4のバルタン星人は召喚されない")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === COST1_LV3), "別名破壊では通常側でコスト3以下のスピリットが召喚される")

    // 3b. 起導による条件無視発動→通常側
    const s2 = game("f57-kido")
    s2.players.p1.trashCards.push(VIPER, COST1_LV3)
    activateBurstCard(s2, "p1", BALTAN_CLONE, "set", true, false, "kido")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === VIPER), "起導の条件無視発動では代替側にならずコスト4のバルタン星人は出ない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === COST1_LV3), "起導の条件無視発動では通常側でコスト3以下が出る")

    // 3c. コスト不足→召喚できない
    const s3 = game("f57-no-cores")
    s3.players.p1.reserve = 0
    s3.players.p1.soulCore = { zone: "trash" }
    placeBurst(s3, "p1", BALTAN_CLONE)
    const b3 = put(s3, "p1", VIPER, 1)
    s3.players.p1.trashCards.push(VIPER)
    destroyTargetsBatch(s3, "p2", [{ pid: "p1", instanceId: b3.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    // 破壊でリザーブへ戻ったコア1個だけではコスト4＋維持コア1＝5個を払えない
    assert(s3.players.p1.field.spirits.length === 0, "コストを支払えなければ召喚できない")
})

console.log("=== 4. BSC24-050 フラッシュ：疲労状態の相手スピリット1体を破壊（回復状態は対象外） ===")
{
    const s = game("bsc24-050-flash")
    s.players.p1.hand.push(BALTAN_CLONE)
    const rested = put(s, "p2", COST1_LV3, 1)
    rested.isRested = true
    const active = put(s, "p2", MAXLV2, 1)
    active.isRested = false
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === rested.instanceId), "疲労状態の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === active.instanceId), "回復状態の相手スピリットは破壊されない")
}

console.log("=== 5. F58（BSC24-052）：notMaxLevel（エレキングありで同時破壊／最高Lv・不在時は対象外） ===")
{
    // 5a. エレキングあり：コスト6以下（MAXLV2 Lv2＝最高Lv）＋コスト8 Lv1（notMaxLevel）を同時破壊（対話あり）
    const s1 = game("f58-eleking-interactive", true)
    put(s1, "p1", ELEKING, 1)
    const lowCostMaxLv = put(s1, "p2", MAXLV2, 3) // コスト0・Lv2（最高Lv）
    const highCostNotMax = put(s1, "p2", COST8_LV3, 1) // コスト8・Lv1（最大Lv3なので最高Lvではない）
    const highCostMaxLv = put(s1, "p2", COST8_LV3, 8) // コスト8・Lv3（最高Lv）
    s1.players.p1.hand.push(SHOCK)
    handleAction(s1, "p1", { type: "castMagic", handIndex: s1.players.p1.hand.length - 1, timing: "flash" })
    // 対話選択：1体目（コスト6以下）は lowCostMaxLv、2体目（notMaxLevel）は highCostNotMax のみ候補のはず
    let steps = 0
    while (s1.pendingChoice && steps < 10) {
        steps++
        const pc = s1.pendingChoice
        if (pc.kind === "target") {
            assert(!pc.candidates.includes(highCostMaxLv.instanceId), "最高Lvのコスト8スピリットはどちらの候補にも入らない")
            handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            handleAction(s1, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else {
            handleAction(s1, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === lowCostMaxLv.instanceId), "コスト6以下の相手スピリットが破壊された")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === highCostNotMax.instanceId), "最高Lvでない相手スピリットも同時破壊された")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === highCostMaxLv.instanceId), "最高Lvのコスト8相手スピリットは破壊されない")

    // 5b. 相手が最高Lvのみ（最大Lv2のLv2と最大Lv3のLv3）→2体目 notMaxLevel は対象外
    const s2 = game("f58-all-max")
    put(s2, "p1", ELEKING, 1)
    const lv2Max = put(s2, "p2", MAXLV2, 3) // コスト0・Lv2（最高Lv）
    const lv3Max = put(s2, "p2", COST8_LV3, 8) // コスト8・Lv3（最高Lv）
    s2.players.p1.hand.push(SHOCK)
    handleAction(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1, timing: "flash" })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === lv2Max.instanceId), "コスト6以下の1体は破壊される")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === lv3Max.instanceId), "最高Lvのスピリットは notMaxLevel の対象外で残る")

    // 5c. エレキング不在→コスト6以下の1体のみ破壊
    const s3 = game("f58-no-eleking")
    const low = put(s3, "p2", MAXLV2, 1)
    const highNotMax = put(s3, "p2", COST8_LV3, 1)
    s3.players.p1.hand.push(SHOCK)
    handleAction(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1, timing: "flash" })
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "エレキング不在でもコスト6以下は破壊される")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === highNotMax.instanceId), "エレキング不在なら最高Lvでないコスト8は破壊されない")
}

console.log("=== 6. BSC24-048・049・051（既存器＋ソウルコアありの場面） ===")
{
    // 6a. BSC24-048 溶岩熱線：自分のネクサス2つを破壊してBP8000以下の相手スピリット2体破壊
    const s1 = game("bsc24-048")
    putNexus(s1, "p1", NEXUS)
    putNexus(s1, "p1", NEXUS)
    put(s1, "p2", MAXLV2, 1)
    put(s1, "p2", COST1_LV3, 1)
    s1.players.p1.hand.push(LAVA)
    handleAction(s1, "p1", { type: "castMagic", handIndex: s1.players.p1.hand.length - 1, timing: "flash" })
    assert(s1.players.p1.field.nexuses.length === 0, "自分のネクサス2つが破壊された")
    assert(s1.players.p2.field.spirits.length === 0, "破壊したネクサス2つにつきBP8000以下の相手スピリット2体が破壊された")

    // 6b. BSC24-049 ベリアルジェノサンダー：ソウルコアが乗った相手スピリットからコアをリザーブへ（ベリアル不在＝1個）
    const s2 = game("bsc24-049-soul")
    const target = put(s2, "p2", COST1_LV3, 2)
    s2.players.p2.soulCore = { zone: "instance", instanceId: target.instanceId }
    const resBefore = s2.players.p2.reserve
    s2.players.p1.hand.push(BELIAL_RAY)
    handleAction(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1, timing: "flash" })
    assert(s2.players.p2.reserve === resBefore + 1, "ベリアル不在時は相手スピリットからコア1個が相手リザーブへ移る")

    // 6c. BSC24-051 ペンシル爆弾：ソウルコア使用で「怪獣」をデッキ下へ／未使用なら手札へ
    const s3 = game("bsc24-051-soul")
    const kaiju = put(s3, "p2", TWIN_TAIL, 1)
    s3.players.p1.reserve = 3
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand.push(PENCIL)
    const deckBefore = s3.players.p2.deck.length
    const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1, timing: "flash", paySoulCoreFromReserve: true })
    assert(err3 === null, `ソウルコア使用でペンシル爆弾を使用できた（err=${String(err3)}）`)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === kaiju.instanceId), "ソウルコア使用で怪獣が場を離れた")
    assert(s3.players.p2.deck.length === deckBefore + 1 && s3.players.p2.deck[s3.players.p2.deck.length - 1] === TWIN_TAIL, "ソウルコア使用でデッキの下に戻った")

    const s4 = game("bsc24-051-no-soul")
    put(s4, "p2", TWIN_TAIL, 1)
    s4.players.p1.reserve = 4
    s4.players.p1.soulCore = { zone: "trash" }
    s4.players.p1.hand.push(PENCIL)
    handleAction(s4, "p1", { type: "castMagic", handIndex: s4.players.p1.hand.length - 1, timing: "flash" })
    assert(s4.players.p2.hand.includes(TWIN_TAIL), "ソウルコア未使用なら手札に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1535）")
