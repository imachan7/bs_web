// smoke パート2004（BS44 u04：既存部品で組んだ黄・青13枚の全エントリと不発場面）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { attachBrave } from "../../server/src/logic/brave"

const VANILLA_1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA_2 = "BS01-003" // ブロントザウルス（赤・コスト2・バニラ）
const COST3_SPIRIT = "BS44-051" // 天使ルルエル（コスト3・天霊）
const COST5_SPIRIT = "BS39-045" // 持国天将シュトラ（コスト5）
const MILL_SPIRIT = "BS39-044" // Lv2 アタック時に相手デッキ3枚破棄（爆蒼）
const SERAPH_1 = "BS40-X05" // 火の熾天使アラフィエル
const SERAPH_2 = "BS41-X05" // 風の熾天使エアリフェル
const SERAPH_3 = "BS43-X05" // 土の熾天使ラムディエル

console.log("=== 前提: BS44 u04 カードの機械確認 ===")
{
    assert(getCard("BS44-049").name === "不思議王国モクバエ" && getCard("BS44-049").type === "spirit", "BS44-049")
    assert(getCard("BS44-051").name === "天使ルルエル" && getCard("BS44-051").type === "spirit", "BS44-051")
    assert(getCard("BS44-071").name === "天戦車メルカバー" && getCard("BS44-071").type === "brave", "BS44-071")
    assert(getCard("BS44-081").name === "統一首都ルミナ・エテルナ" && getCard("BS44-081").type === "nexus", "BS44-081")
    assert(getCard("BS44-093").name === "ヒーリングエイド" && getCard("BS44-093").type === "magic", "BS44-093")
    assert(getCard("BS44-094").name === "エレメンタルマジック" && getCard("BS44-094").type === "magic", "BS44-094")
    assert(getCard("BS44-RV005").name === "天使長トロン" && getCard("BS44-RV005").type === "spirit", "BS44-RV005")
    assert(getCard("BS44-X05").name === "水の熾天使ミレディエル" && getCard("BS44-X05").type === "spirit", "BS44-X05")
    assert(getCard("BS44-061").name === "砂海の戦士モウサ" && getCard("BS44-061").type === "spirit", "BS44-061")
    assert(getCard("BS44-066").name === "オベリスク・ゴレム" && getCard("BS44-066").type === "spirit", "BS44-066")
    assert(getCard("BS44-072").name === "ジャッカル・アームズ" && getCard("BS44-072").type === "brave", "BS44-072")
    assert(getCard("BS44-084").name === "砂海の人工オアシス" && getCard("BS44-084").type === "nexus", "BS44-084")
    assert(getCard("BS44-RV006").name === "轟剣士レーヴェン" && getCard("BS44-RV006").type === "spirit", "BS44-RV006")
    assert(getCard(COST5_SPIRIT).cost === 5, "COST5_SPIRITはコスト5")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_1)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_1)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    return brave
}

function coresForLv(cardId: string, lv: number): number {
    return getCard(cardId).levels.find((l) => l.level === lv)!.cores
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

function resolveAllChoices(s: GameState, accept = true) {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (!accept && c.optional) {
            handleAction(s, c.pid, { type: "resolveChoice" })
        } else if (c.kind === "option") {
            const opts = c.options ?? []
            const isDecline = (o: string) => /使わない|しない|発動しない|キャンセル|払わない|置かない|戻さない|破棄しない|ドローしない|いいえ|スキップ/.test(o)
            const picked = accept
                ? (opts.find((o) => !isDecline(o)) ?? opts[0]!)
                : (opts.find((o) => isDecline(o)) ?? opts[opts.length - 1]!)
            handleAction(s, c.pid, { type: "resolveChoice", option: picked })
        } else if (c.kind === "target") {
            handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        } else if (c.kind === "card") {
            handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        } else {
            break
        }
    }
}

console.log("=== 1. BS44-051 天使ルルエル（e1: トラッシュ→ライフでLv2からブロックされない / e2: 熾天使で1ドロー） ===")
{
    const s = game("bs44-051-ok", false)
    const lulu = putSpirit(s, "p1", "BS44-051", coresForLv("BS44-051", 2))
    putSpirit(s, "p1", "BS44-X05", 1) // 熾天使
    const oppLv2 = putSpirit(s, "p2", VANILLA_1, coresForLv(VANILLA_1, 2))
    const oppLv1 = putSpirit(s, "p2", VANILLA_1, 1)
    s.players.p1.trashCores = 1
    const lifeBefore = s.players.p1.life
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: lulu.instanceId })
    resolveAllChoices(s, true)
    assert(s.players.p1.life === lifeBefore + 1 && s.players.p1.trashCores === 0, "BS44-051-e1: トラッシュのコア1個をライフに置いた")
    assert(s.players.p1.hand.length === handBefore + 1, "BS44-051-e2: 熾天使がいるので1ドロー")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppLv2.instanceId }) !== null, "BS44-051-e1: Lv2の相手スピリットはブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppLv1.instanceId }) === null, "BS44-051-e1: Lv1の相手スピリットはブロックできる")

    const s2 = game("bs44-051-no", false)
    const lulu2 = putSpirit(s2, "p1", "BS44-051", coresForLv("BS44-051", 2))
    const oppLv2b = putSpirit(s2, "p2", VANILLA_1, coresForLv(VANILLA_1, 2))
    s2.players.p1.trashCores = 0
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: lulu2.instanceId })
    assert(s2.players.p1.life === 5, "BS44-051-e1 不発: トラッシュ0個ではライフが増えない")
    assert(s2.players.p1.hand.length === 0, "BS44-051-e2 不発: 熾天使がいなければドローしない")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppLv2b.instanceId }) === null, "BS44-051-e1 不発: 払っていなければLv2相手もブロックできる")
}

console.log("=== 2. BS44-071 天戦車メルカバー（e1: 合体中アタック時 BP-7000・BP0破壊・破壊したらブロックされない） ===")
{
    const s = game("bs44-071-hit", false)
    const host = putSpirit(s, "p1", COST5_SPIRIT, 1)
    combineBrave(s, "p1", host, "BS44-071")
    const small = putSpirit(s, "p2", VANILLA_1, 1) // BP1000 → BP0破壊
    const guard = putSpirit(s, "p2", "BS44-066", 4) // Lv2 BP14000（残る）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(!s.pendingChoice, "BS44-071-e1: 解決完了")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === small.instanceId), "BS44-071-e1: BP0になったスピリットを破壊")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: guard.instanceId }) !== null, "BS44-071-e1: 破壊したのでブロックされない")

    const s2 = game("bs44-071-miss", false)
    const host2 = putSpirit(s2, "p1", COST5_SPIRIT, 1)
    combineBrave(s2, "p1", host2, "BS44-071")
    const big = putSpirit(s2, "p2", "BS44-066", 4) // BP14000 → BP7000で残る
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BS44-071-e1 不発: BPが残れば破壊されない")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: big.instanceId }) === null, "BS44-071-e1 不発: 破壊していないのでブロックできる")
}

console.log("=== 3. BS44-081 統一首都ルミナ・エテルナ（e1: ライフ増加で相手バウンス / e2: Lv2天霊はLv1からブロックされない） ===")
{
    const s = game("bs44-081", false)
    putNexus(s, "p1", "BS44-081", 2) // Lv2
    const lulu = putSpirit(s, "p1", "BS44-051", 1) // 天霊
    putSpirit(s, "p2", VANILLA_1, 1) // Lv1
    putSpirit(s, "p2", VANILLA_1, coresForLv(VANILLA_1, 2)) // Lv2
    s.players.p1.trashCores = 1
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: lulu.instanceId })
    assert(s.players.p2.hand.length === 1 && s.players.p2.field.spirits.length === 1, "BS44-081-e1: 自分のアタックステップにライフ増加で相手スピリット1体を手札に戻す")

    const s2 = game("bs44-081-e2", false)
    putNexus(s2, "p1", "BS44-081", 2) // Lv2
    const angel = putSpirit(s2, "p1", "BS44-051", 1) // 天霊
    const o1 = putSpirit(s2, "p2", VANILLA_1, 1) // Lv1
    const o2 = putSpirit(s2, "p2", VANILLA_1, coresForLv(VANILLA_1, 2)) // Lv2
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: angel.instanceId })
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: o1.instanceId }) !== null, "BS44-081-e2: Lv2時、天霊はLv1相手からブロックされない")
    assert(handleAction(s2, "p2", { type: "block", instanceId: o2.instanceId }) === null, "BS44-081-e2: Lv2相手はブロックできる")

    const s3 = game("bs44-081-lv1", false)
    putNexus(s3, "p1", "BS44-081", 0) // Lv1
    const angel3 = putSpirit(s3, "p1", "BS44-051", 1)
    const o3 = putSpirit(s3, "p2", VANILLA_1, 1) // Lv1
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: angel3.instanceId })
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: o3.instanceId }) === null, "BS44-081-e2 不発: Lv1ではLv1相手もブロックできる")
}

console.log("=== 4. BS44-093 ヒーリングエイド（e1: 天霊1体回復、ライフ3以下でさらに1体、ターン1同名） ===")
{
    const s = game("bs44-093-hi", false)
    const a1 = putSpirit(s, "p1", "BS44-051", 1)
    const a2 = putSpirit(s, "p1", "BS44-RV005", 1)
    a1.isRested = true
    a2.isRested = true
    s.players.p1.life = 5
    s.players.p1.hand = ["BS44-093", "BS44-093"]
    const err1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAllChoices(s, true)
    assert(err1 === null, "BS44-093-e1: 1枚目を使用できた")
    const refreshedCount = [a1, a2].filter((x) => !x.isRested).length
    assert(refreshedCount === 1, `BS44-093-e1: ライフ5では1体のみ回復 (actual=${refreshedCount})`)
    const err2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 !== null, "BS44-093-e1: ターンに1回しか使えない（同名2枚目は不可）")

    const s2 = game("bs44-093-lo", false)
    const b1 = putSpirit(s2, "p1", "BS44-051", 1)
    const b2 = putSpirit(s2, "p1", "BS44-RV005", 1)
    b1.isRested = true
    b2.isRested = true
    s2.players.p1.life = 3
    s2.players.p1.hand = ["BS44-093"]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAllChoices(s2, true)
    assert(!b1.isRested && !b2.isRested, "BS44-093-e1: ライフ3以下ならさらに1体で計2体回復")
}

console.log("=== 5. BS44-094 エレメンタルマジック（e1: BP-10000破壊 + 異名熾天使4体で相手アタック/ブロック不可） ===")
{
    const s = game("bs44-094-4", false)
    putSpirit(s, "p1", SERAPH_1, 1)
    putSpirit(s, "p1", SERAPH_2, 1)
    putSpirit(s, "p1", SERAPH_3, 1)
    const seraph4 = putSpirit(s, "p1", "BS44-X05", 1)
    const oppSmall = putSpirit(s, "p2", VANILLA_1, 1)
    const oppBig = putSpirit(s, "p2", "BS44-066", 4) // BP14000
    s.players.p1.hand = ["BS44-094"]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "BS44-094-e1: BP-10000でBP0破壊")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: seraph4.instanceId })
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBig.instanceId }) !== null, "BS44-094-e1: 異名熾天使4体で相手スピリットはブロックできない")

    const s2 = game("bs44-094-3", false)
    putSpirit(s2, "p1", SERAPH_1, 1)
    putSpirit(s2, "p1", SERAPH_2, 1)
    putSpirit(s2, "p1", "BS44-X05", 1)
    const dup = putSpirit(s2, "p1", "BS44-X05", 1)
    const oppBig2 = putSpirit(s2, "p2", "BS44-066", 4)
    s2.players.p1.hand = ["BS44-094"]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: dup.instanceId })
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppBig2.instanceId }) === null, "BS44-094-e1 不発: 異名が3種だけではブロック不可にならない")
}

console.log("=== 6. BS44-RV005 天使長トロン（e1: 煌臨 / e2: 煌臨非所持からアンブロッカブル / e3a/e3b: Lv2聖命） ===")
{
    const s = game("bs44-rv005", false)
    const base = putSpirit(s, "p1", "BS44-051", 3) // 天霊・コスト3
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["BS44-RV005"]
    const oppNoKourin = putSpirit(s, "p2", VANILLA_1, 1)
    const oppKourin = putSpirit(s, "p2", "BS44-RV005", 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const errKr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errKr === null && base.cardId === "BS44-RV005", "BS44-RV005-e1: 天霊＆コスト3以上に煌臨できる")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    base.isRested = false
    base.cores = coresForLv("BS44-RV005", 2)
    refreshLevelAsOverrides(s)
    const lifeBefore = s.players.p1.life
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppNoKourin.instanceId }) !== null, "BS44-RV005-e2: 《煌臨》を持たない相手スピリットはブロックできない")
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.life === lifeBefore + 1, "BS44-RV005-e3a/e3b: Lv2【聖命】で相手ライフ減少時に自ライフ+1")

    base.isRested = false
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppKourin.instanceId }) === null, "BS44-RV005-e2: 《煌臨》を持つ相手スピリットはブロックできる")
}

console.log("=== 7. BS44-X05 水の熾天使ミレディエル（e1: 煌臨 / e2a/e2b: ゲーム1回ライフ+3 / e3: ライフ→自身で回復＆デッキ下） ===")
{
    const s = game("bs44-x05-atk", false)
    const base = putSpirit(s, "p1", "BS44-RV005", 3) // 天霊・コスト6
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["BS44-X05"]
    const opp = putSpirit(s, "p2", VANILLA_1, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const errKr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errKr === null && base.cardId === "BS44-X05", "BS44-X05-e1: 天霊＆コスト6以上に煌臨できる")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    base.isRested = false
    const lv2Cores = coresForLv("BS44-X05", 2)
    base.cores = lv2Cores
    refreshLevelAsOverrides(s)
    const lifeBefore = s.players.p1.life
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    resolveAllChoices(s, true)
    assert(s.players.p1.life === lifeBefore + 2, `BS44-X05-e2a/e3: ライフ+3とライフ→自身(-1)で差し引き+2 (before=${lifeBefore}, after=${s.players.p1.life})`)
    assert(!base.isRested && base.cores === lv2Cores + 1, `BS44-X05-e3: 自身が回復しコア+1 (rested=${base.isRested}, cores=${base.cores})`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BS44-X05-e3: 相手スピリット1体をデッキの下に戻した")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA_1, "BS44-X05-e3: デッキ下に戻っている")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    endTurn(s)
    endTurn(s)
    s.interactiveTargets = true
    handleAction(s, "p1", { type: "nextPhase" })
    const lifeNext = s.players.p1.life
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    resolveAllChoices(s, false)
    assert(s.players.p1.life === lifeNext, "BS44-X05-e2a: ゲーム中1回のため2回目はライフが増えない")
    assert(base.isRested, "BS44-X05-e3 断り: 断れば回復しない")

    const s2 = game("bs44-x05-blk", false)
    const x05 = putSpirit(s2, "p2", "BS44-X05", 1) // Lv1
    const atk = putSpirit(s2, "p1", VANILLA_1, 1)
    const life2 = s2.players.p2.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "block", instanceId: x05.instanceId })
    assert(s2.players.p2.life === life2 + 3, "BS44-X05-e2b: ブロック時にボイドからコア3個をライフに置く")
}

console.log("=== 8. BS44-061 砂海の戦士モウサ（e1: 破壊時ネクサス疲労で同状態残留・ターン1 / e2: アンブロッカブルをブロック可） ===")
{
    const s = game("bs44-061", false)
    const mousa = putSpirit(s, "p1", "BS44-061", 2) // Lv2
    const nex1 = putNexus(s, "p1", "BS44-084", 0)
    const nex2 = putNexus(s, "p1", "BS44-084", 0)
    mousa.isRested = true
    destroySpirit(s, "p1", mousa.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === mousa.instanceId), "BS44-061-e1: ネクサス疲労でフィールドに残る")
    assert(mousa.isRested === true, "BS44-061-e1: 同じ状態（疲労）で残る")
    assert(nex1.isRested || nex2.isRested, "BS44-061-e1: ネクサス1つが疲労した")
    destroySpirit(s, "p1", mousa.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === mousa.instanceId), "BS44-061-e1: 同ターン2回目はターン1制限で残れない")

    const s2 = game("bs44-061-blk", false)
    const tron = putSpirit(s2, "p1", "BS44-RV005", 1)
    const mousaLv2 = putSpirit(s2, "p2", "BS44-061", 2) // Lv2
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: tron.instanceId })
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: mousaLv2.instanceId }) === null, "BS44-061-e2: Lv2モウサはアンブロッカブル効果持ちをブロックできる")

    const s3 = game("bs44-061-lv1", false)
    const tron3 = putSpirit(s3, "p1", "BS44-RV005", 1)
    const mousaLv1 = putSpirit(s3, "p2", "BS44-061", 1) // Lv1
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: tron3.instanceId })
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: mousaLv1.instanceId }) !== null, "BS44-061-e2 不発: Lv1ではブロックできない")
}

console.log("=== 9. BS44-066 オベリスク・ゴレム（e1: 煌臨 / e2a/e2b: 相手手札6枚以上で全破棄＆相手2ドロー / e3: Lv2ネクサス数+1体破壊） ===")
{
    const s = game("bs44-066-kr", false)
    const base = putSpirit(s, "p1", "BS44-RV006", 1) // 青・コスト6
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["BS44-066"]
    s.players.p2.hand = [VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const errKr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errKr === null && base.cardId === "BS44-066", "BS44-066-e1: 青＆コスト5以上に煌臨できる")
    assert(s.players.p2.trashCards.length === 6 && s.players.p2.hand.length === 2, "BS44-066-e2a: 煌臨時に相手手札6枚を全破棄し相手が2ドロー")

    const s2 = game("bs44-066-atk", false)
    const obe = putSpirit(s2, "p1", "BS44-066", 4) // Lv2
    putNexus(s2, "p1", "BS44-084", 0) // ネクサス1 → 計2体破壊
    const t1 = putSpirit(s2, "p2", COST5_SPIRIT, 1)
    combineBrave(s2, "p2", t1, "BS44-072") // 合体コスト9だがブレイヴ無視で5 <= 7
    const t2 = putSpirit(s2, "p2", COST3_SPIRIT, 1)
    const tBig = putSpirit(s2, "p2", "BS44-066", 1) // コスト8（対象外）
    s2.players.p2.hand = [VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: obe.instanceId })
    assert(s2.players.p2.trashCards.length >= 6 && s2.players.p2.hand.length === 2, "BS44-066-e2b: アタック時に相手手札6枚全破棄＆相手2ドロー")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === t1.instanceId), "BS44-066-e3: ブレイヴのコストを無視してコスト5破壊")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === t2.instanceId), "BS44-066-e3: ネクサス1つで2体目も破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === tBig.instanceId), "BS44-066-e3: コスト8は破壊されない")

    const s3 = game("bs44-066-5", false)
    const obe3 = putSpirit(s3, "p1", "BS44-066", 1) // Lv1
    s3.players.p2.hand = [VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1, VANILLA_1]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: obe3.instanceId })
    assert(s3.players.p2.hand.length === 5 && s3.players.p2.trashCards.length === 0, "BS44-066-e2b 不発: 相手手札5枚では破棄しない")
}

console.log("=== 10. BS44-072 ジャッカル・アームズ（e1: 合体中アタック時 1ドロー1破棄、青破棄でコスト5以下破壊） ===")
{
    const s = game("bs44-072-blue", false)
    const host = putSpirit(s, "p1", COST5_SPIRIT, 1)
    combineBrave(s, "p1", host, "BS44-072")
    s.players.p1.deck = ["BS44-061", "BS44-061"]
    const opp = putSpirit(s, "p2", COST5_SPIRIT, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BS44-072-e1: 青を破棄したのでコスト5破壊")

    const s2 = game("bs44-072-red", false)
    const host2 = putSpirit(s2, "p1", COST5_SPIRIT, 1)
    combineBrave(s2, "p1", host2, "BS44-072")
    s2.players.p1.deck = [VANILLA_1, VANILLA_1]
    const opp2 = putSpirit(s2, "p2", COST5_SPIRIT, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "BS44-072-e1 不発: 青以外を破棄したら破壊しない")
}

console.log("=== 11. BS44-084 砂海の人工オアシス（e1a/e1b: 破壊orデッキ破棄でターン1青スピリットへ+1コア / e2: Lv2獣頭バースト耐性） ===")
{
    const s = game("bs44-084-e1a", false)
    putNexus(s, "p1", "BS44-084", 1) // Lv2
    const blue = putSpirit(s, "p1", "BS44-061", 1) // 青・獣頭
    const killer = putSpirit(s, "p1", "BS44-RV006", 1) // アタック時コスト1破壊
    const miller = putSpirit(s, "p1", MILL_SPIRIT, 3) // Lv2アタック時相手デッキ3枚破棄（自身e1でも+1）
    putSpirit(s, "p2", VANILLA_1, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: killer.instanceId })
    const totalAfterKill = s.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    assert(totalAfterKill === 6, `BS44-084-e1a: 自スピリットが相手スピリット破壊で青スピリットにボイド+1コア (actual=${totalAfterKill})`)
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "attack", instanceId: miller.instanceId })
    const totalAfterMill = s.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    assert(totalAfterMill === 7, `BS44-084-e1a/e1b: ターンに1回を共有するためオアシス分は増えない (actual=${totalAfterMill})`)
    assert(boardResistanceAgainst(s, "p1", blue, { actorPid: "p2", sourceType: "magic", op: "destroy", scope: "targeted", burst: true }) !== null, "BS44-084-e2: Lv2で系統「獣頭」は相手バースト効果を受けない")

    const s2 = game("bs44-084-e1b", false)
    putNexus(s2, "p1", "BS44-084", 0) // Lv1
    const blue2 = putSpirit(s2, "p1", "BS44-061", 1)
    const miller2 = putSpirit(s2, "p1", MILL_SPIRIT, 3) // Lv2
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: miller2.instanceId })
    const total2 = s2.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    assert(total2 === 6, `BS44-084-e1b: 自スピリットが相手デッキ破棄で青スピリットにボイド+1コア (actual=${total2})`)
    assert(boardResistanceAgainst(s2, "p1", blue2, { actorPid: "p2", sourceType: "magic", op: "destroy", scope: "targeted", burst: true }) === null, "BS44-084-e2 不発: Lv1ではバースト耐性なし")
}

console.log("=== 12. BS44-RV006 轟剣士レーヴェン（e1: コスト1/3/5/7/9破壊 / e2: 獣頭BP+5000 / e3a/e3b: 強襲2） ===")
{
    const s = game("bs44-rv006", false)
    const lowen = putSpirit(s, "p1", "BS44-RV006", 4) // Lv2・獣頭・BP8000
    const beast = putSpirit(s, "p1", "BS44-061", 1) // Lv1・獣頭・BP3000
    const nonBeast = putSpirit(s, "p1", VANILLA_1, 1) // 非獣頭・BP1000
    const n1 = putNexus(s, "p1", "BS44-084", 0)
    const n2 = putNexus(s, "p1", "BS44-084", 0)
    const n3 = putNexus(s, "p1", "BS44-084", 0)
    const o1 = putSpirit(s, "p2", VANILLA_1, 1) // コスト1 → 破壊
    const o2 = putSpirit(s, "p2", VANILLA_2, 1) // コスト2 → 残る
    const o3 = putSpirit(s, "p2", COST3_SPIRIT, 1) // コスト3 → 破壊
    const o5 = putSpirit(s, "p2", COST5_SPIRIT, 1) // コスト5 → 破壊

    assert(effectiveBp(s, "p1", beast) === 3000, "BS44-RV006-e2 不発: メインステップでは獣頭BP+5000されない")

    handleAction(s, "p1", { type: "nextPhase" })
    assert(effectiveBp(s, "p1", beast) === 8000, "BS44-RV006-e2: 自アタックステップに獣頭BP+5000")
    assert(effectiveBp(s, "p1", nonBeast) === 1000, "BS44-RV006-e2: 非獣頭はBP+5000されない")

    handleAction(s, "p1", { type: "attack", instanceId: lowen.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "BS44-RV006-e1: コスト1破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === o2.instanceId), "BS44-RV006-e1: コスト2は残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o3.instanceId), "BS44-RV006-e1: コスト3破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o5.instanceId), "BS44-RV006-e1: コスト5破壊")
    assert(!lowen.isRested && [n1, n2, n3].filter((n) => n.isRested).length === 1, "BS44-RV006-e3a/e3b: 強襲1回目で回復")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    handleAction(s, "p1", { type: "attack", instanceId: lowen.instanceId })
    assert(!lowen.isRested && [n1, n2, n3].filter((n) => n.isRested).length === 2, "BS44-RV006-e3a/e3b: 強襲2回目で回復")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    handleAction(s, "p1", { type: "attack", instanceId: lowen.instanceId })
    assert(lowen.isRested && [n1, n2, n3].filter((n) => n.isRested).length === 2, "BS44-RV006-e3a/e3b: 3回目は強襲:2の上限で回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2004）")
