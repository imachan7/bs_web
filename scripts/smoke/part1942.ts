// smoke パート1942（煌臨編 段4 u11：BS43-012・023・083・036・039・059・064・081・CP02・CP03・RV028・RV031。issue #2015）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectSources,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules"

const C012 = "BS43-012" // 大鎌のネックチョッパー（紫・コスト3）
const C023 = "BS43-023" // 甲蛾忍ゲンマコガネ（緑・コスト3）
const C083 = "BS43-083" // 断崖砦（緑・ネクサス・コスト4）
const C036 = "BS43-036" // 秩序の戦乙女機ヴァルトラウテ（白・コスト3）
const C039 = "BS43-039" // 機械戦隊ツキノワグリズリー（白・コスト4）
const C059 = "BS43-059" // 龍皇海賊団キャプテン・コック（青・コスト2）
const C064 = "BS43-064" // 爆蒼海賊団 二番隊隊長ヌビアス（青・コスト4）
const C081 = "BS43-081" // 紫の聖遺物（紫・ネクサス・コスト4）
const CP02 = "BS43-CP02" // 輝石十二晶 四月道化フール・バング（白・コスト6）
const CP03 = "BS43-CP03" // 輝石十二晶 三月軍神マチルス（黄・コスト6）
const RV028 = "BS43-RV028" // 合成恐竜ディノゾール（青・コスト3）
const RV031 = "BS43-RV031" // 神造巨兵オリハルコン・ゴレム（青・コスト7）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN0 = "BS01-050" // ビートビートル（緑・コスト0・緑シンボル）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・コスト1・白シンボル）
const YELLOW0 = "BS02-049" // ピヨン（黄・コスト0・黄シンボル）
const BLUE0 = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・青シンボル）
const PURPLE = "BS01-031" // デス・ハーデス（紫・コスト3・バニラ）
const NINPUU = "BS31-025" // 甲蛾忍ホッパ（緑・忍風）
const BUOU = "BS01-084" // ガトリングスタンド（白・武装）
const FRUIT = "BS35-052" // 果物人スイカドン（黄・漂精・BPオーラ）
const NEXUS3 = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const MAGIC3 = "BS01-136" // ギャザーフォース（緑・マジック・コスト3）
const MAGIC4 = "BS01-117" // ダブルドロー（赤・マジック・コスト4）
const FLASH_MAGIC = "BS01-135" // パワーオーラ（緑・マジック・コスト3・フラッシュ）
const WHITE_SBURST = "BS32-036" // 機巧要塞ハクゲイン（白・Sバースト）
const BURST_CARD = "BS14-091" // 双光気弾（赤・バースト持ちマジック）
const ANGEL = "BS40-053" // 煌天使レジエル（黄・《煌臨：黄＆コスト3以上》）
const KYOSHU = "BS07-052" // 隼の剣士ファルコニア（青・【強襲：1】）
const MAIN_MAGIC = "BS14-099" // 武迅衝（緑・マジック・コスト2・メイン効果のみ）
const BURST_SUMMON = "BS14-X01" // 龍の覇王ジーク・ヤマト・フリード（バースト：破壊→自身を無償召喚）
const ARMOR_GRANT = "BS03-X10" // 凍獣マン・モール（Lv3：自分のスピリットすべてに【装甲：赤/紫/緑/黄/青】）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        [C012]: "大鎌のネックチョッパー", [C023]: "甲蛾忍ゲンマコガネ", [C083]: "断崖砦",
        [C036]: "秩序の戦乙女機ヴァルトラウテ", [C039]: "機械戦隊ツキノワグリズリー",
        [C059]: "龍皇海賊団キャプテン・コック", [C064]: "爆蒼海賊団 二番隊隊長ヌビアス",
        [C081]: "紫の聖遺物", [CP02]: "輝石十二晶 四月道化フール・バング",
        [CP03]: "輝石十二晶 三月軍神マチルス", [RV028]: "合成恐竜ディノゾール",
        [RV031]: "神造巨兵オリハルコン・ゴレム",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, `${id}は${name}`)
    assert(getCard(C083).type === "nexus" && getCard(C081).type === "nexus", "083・081はネクサス")
    assert(getCard(FRUIT).name.includes("果物") && getCard(KYOSHU).effects.some((e) => e.kind === "keyword" && e.keyword === "kyoshu"), "果物・強襲の素材")
    assert(getCard(WHITE_SBURST).colors.includes("white") && getCard(WHITE_SBURST).effects.some((e) => e.kind === "burst" && e.sBurst), "白Sバースト素材")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    if (s.phase === "main") assert(handleAction(s, s.turnPlayer, { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言")
}

console.log("=== 1. BS43-012: デッキ破棄不可・破壊耐性・効果召喚+1コスト（お互い） ===")
{
    const s = game("u11-012")
    const self = put(s, "p1", C012, 1)
    const deck0 = s.players.p2.deck.length
    resolveAction(s, "p1", self, { type: "discard", from: "deck", side: "opponent", count: 3 })
    assert(s.players.p2.deck.length === deck0, "お互いのデッキは破棄されない")
    const destroyer = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", destroyer, { type: "destroy", count: 1, filter: { nameContains: "ネックチョッパー" } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === self.instanceId), "相手の効果で破壊されない")
    // 効果召喚：維持1＋余分1＝2必要（場のコアでも払えるので、012の持ち主と反対側で見る）
    const sSur = game("u11-012-surcharge")
    put(sSur, "p2", C012, 1)
    sSur.players.p1.soulCore = { zone: "trash" }
    sSur.players.p1.hand = [VANILLA]
    sSur.players.p1.reserve = 1
    resolveAction(sSur, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 })
    assert(sSur.players.p1.field.spirits.length === 0, "払えないと召喚だけができない")
    sSur.players.p1.reserve = 2
    resolveAction(sSur, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 })
    assert(sSur.players.p1.field.spirits.some((x) => x.cardId === VANILLA) && sSur.players.p1.reserve === 0, "1コスト余分に払って召喚できる")
    // 自分側（012の持ち主）の効果召喚にも掛かる
    const sSur2 = game("u11-012-surcharge-own")
    put(sSur2, "p1", C012, 1)
    sSur2.players.p1.soulCore = { zone: "trash" }
    sSur2.players.p1.hand = [VANILLA]
    sSur2.players.p1.reserve = 0
    resolveAction(sSur2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 })
    assert(!sSur2.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "持ち主自身の効果召喚にも掛かる")
    // 同時召喚は合わせて1コスト（維持2＋余分1＝3）
    const s2 = game("u11-012-batch")
    put(s2, "p1", C012, 1)
    s2.players.p1.hand = [VANILLA, VANILLA]
    s2.players.p1.reserve = 3
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 2 })
    assert(s2.players.p1.field.spirits.filter((x) => x.cardId === VANILLA).length === 2 && s2.players.p1.reserve === 0, "同時召喚の余分は合計1コスト")
    // 通常召喚には掛からない
    const s3 = game("u11-012-normal")
    put(s3, "p2", C012, 1)
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.hand = [VANILLA]
    s3.players.p1.reserve = 2
    const normalErr = handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(normalErr === null, `手札からの普通の召喚には掛からない (${normalErr})`)
    // Q6893：バーストで自身を召喚する効果でも、1コストを払わず召喚しないことを選べる。
    // 召喚以外のバースト効果（破壊）は発揮し、カードはトラッシュへ行く
    const sB = game("u11-012-burst-decline", true)
    put(sB, "p2", C012, 1)
    const victim = put(sB, "p2", VANILLA, 1)
    const atkB = put(sB, "p2", VANILLA, 1)
    sB.players.p1.life = 3
    sB.turnPlayer = "p2"
    placeBurst(sB, "p1", BURST_SUMMON)
    attack(sB, "p2", atkB)
    assert(takeLifeAndResolve(sB, "p1") === null, "ライフを受けてバースト条件を満たす")
    let guardB = 0
    let declined = false
    while (guardB++ < 20) {
        const pc = sB.pendingChoice
        if (pc) {
            if (pc.options?.includes("発動する")) {
                assert(handleAction(sB, pc.pid, { type: "resolveChoice", option: "発動する" }) === null, "バースト発動")
            } else if (pc.candidates?.includes(victim.instanceId)) {
                assert(handleAction(sB, pc.pid, { type: "resolveChoice", instanceId: victim.instanceId }) === null, "破壊対象を選ぶ")
            } else if (pc.optional && pc.skipLabel === "召喚しない") {
                assert(handleAction(sB, pc.pid, { type: "resolveChoice" }) === null, "余分を払わず召喚しない（Q6893）")
                declined = true
            } else if (pc.options) {
                assert(handleAction(sB, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "選択に答える")
            } else if (pc.candidates?.length) {
                assert(handleAction(sB, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "候補を選ぶ")
            } else break
        } else if (sB.isFlashTiming) {
            assert(handleAction(sB, sB.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
        } else break
    }
    assert(declined, "召喚しない選択肢が出た（Q6893）")
    assert(!sB.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "召喚以外のバースト効果（破壊）は発揮した")
    assert(!sB.players.p1.field.spirits.some((x) => x.cardId === BURST_SUMMON), "1コストを払わず召喚しなかった")
    assert(sB.players.p1.trashCards.includes(BURST_SUMMON), "召喚しなかったバーストはトラッシュへ行く")
}

console.log("=== 2. BS43-023: オープンで手札・アクセル・召喚時 ===")
{
    const s = game("u11-023-open", true)
    s.players.p1.deck.unshift(C023)
    resolveAction(s, "p1", null, { type: "revealOpen", count: 1 })
    assert(s.pendingChoice?.kind === "option", "手札に加えるか聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "手札に加える")
    assert(s.players.p1.hand.includes(C023), "手札に加わった")
    const sNo = game("u11-023-open-no", true)
    sNo.players.p1.deck.unshift(C023)
    resolveAction(sNo, "p1", null, { type: "revealOpen", count: 1 })
    assert(handleAction(sNo, "p1", { type: "resolveChoice", option: "手札に加えない" }) === null, "断れる")
    assert(!sNo.players.p1.hand.includes(C023), "断ると手札に入らない")

    const s2 = game("u11-023-accel")
    put(s2, "p1", GREEN0, 1)
    const atk = put(s2, "p1", VANILLA, 1)
    const o1 = put(s2, "p2", VANILLA, 1)
    const o2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C023]
    attack(s2, "p1", atk)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-023-e2" }) === null, "アクセル使用")
    assert(o1.isRested && o2.isRested, "相手2体が疲労した")
    assert(s2.players.p1.tegamoto.includes(C023), "発揮後オープンして手元")

    const s3 = game("u11-023-summon", true)
    s3.players.p1.hand = [C023]
    s3.players.p2.hand = [VANILLA]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    assert(s3.pendingChoice !== null, "相手に破棄するか聞かれる")
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: "破棄しない" }) === null, "破棄しないを選ぶ")
    const inst = s3.players.p1.field.spirits.find((x) => x.cardId === C023)!
    assert(inst.cores === 3, `破棄しなければボイドから2コア（実際${inst.cores}）`)
    const s4 = game("u11-023-summon-empty")
    s4.players.p1.hand = [C023]
    s4.players.p2.hand = []
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0 }) === null, "召喚（相手手札0）")
    assert(s4.players.p1.field.spirits.find((x) => x.cardId === C023)!.cores === 3, "手札が無くても2コア置く")
}

console.log("=== 3. BS43-083: オープンで無償配置・忍風BP+2000・Lv2バースト封じ ===")
{
    const s = game("u11-083-open", true)
    s.players.p1.deck.unshift(C083)
    const reserve0 = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "revealOpen", count: 1 })
    assert(s.pendingChoice?.kind === "option", "配置するか聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "配置する" }) === null, "配置する")
    if (s.pendingChoice?.options?.some((o) => o.startsWith("コア0個"))) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options.find((o) => o.startsWith("コア0個"))! }) === null, "置くコア0個を選ぶ")
    }
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === C083), "コストを支払わずに配置できた")
    assert(s.players.p1.reserve === reserve0, "配置コストは払っていない")
    const sNo = game("u11-083-open-no", true)
    sNo.players.p1.deck.unshift(C083)
    resolveAction(sNo, "p1", null, { type: "revealOpen", count: 1 })
    assert(handleAction(sNo, "p1", { type: "resolveChoice", option: "配置しない" }) === null, "断れる")
    assert(sNo.players.p1.field.nexuses.length === 0, "断ると配置されない")

    const s2 = game("u11-083-aura")
    put(s2, "p1", C083, 0)
    const nin = put(s2, "p1", NINPUU, 1)
    const base = getCard(NINPUU).levels[0]!.bp!
    assert(effectiveBp(s2, "p1", nin) === base + 2000, "忍風すべてBP+2000")
    const other = put(s2, "p1", VANILLA, 1)
    assert(effectiveBp(s2, "p1", other) === getCard(VANILLA).levels[0]!.bp, "忍風以外は上がらない")

    const s3 = game("u11-083-lock")
    put(s3, "p1", C083, 2)
    const nin3 = put(s3, "p1", NINPUU, 1)
    placeBurst(s3, "p2", WHITE_SBURST)
    attack(s3, "p1", nin3)
    let guard = 0
    while (s3.isFlashTiming && !s3.pendingChoice && guard++ < 10) handleAction(s3, s3.priorityPlayer, { type: "pass" })
    takeLifeAndResolve(s3, "p2")
    assert(s3.players.p2.life === 4 && s3.players.p2.burst === WHITE_SBURST, "忍風アタック中は相手バーストを発動できない")
}

console.log("=== 4. BS43-036: アクセル・重装甲・Lv2メインのコスト3ネクサス/マジック停止 ===")
{
    const s = game("u11-036-accel")
    const buou = put(s, "p1", BUOU, 1)
    buou.isRested = true
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C036]
    attack(s, "p1", atk)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-036-e1" }) === null, "アクセル使用")
    assert(!buou.isRested && s.players.p1.tegamoto.includes(C036), "武装1体回復→手元")
    const self = put(s, "p1", C036, 1)
    const purpleSrc = put(s, "p2", PURPLE, 1)
    resolveAction(s, "p2", purpleSrc, { type: "destroy", count: 1, filter: { nameContains: "ヴァルトラウテ" } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === self.instanceId), "重装甲：紫の効果を受けない")

    // Lv2・メインステップ：コスト3マジックは使えない／コスト4は使える
    const s2 = game("u11-036-stop")
    put(s2, "p2", C036, 2)
    s2.players.p1.hand = [MAGIC3]
    const reserve0 = s2.players.p1.reserve
    const err = handleAction(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(err !== null && s2.players.p1.reserve === reserve0, "メインステップのコスト3マジック効果は発揮されない")
    s2.players.p1.hand = [MAGIC4]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "コスト4マジックは止まらない")
    // コスト3ネクサスも発生源から外れる
    const nex = put(s2, "p1", NEXUS3, 0)
    assert(!effectSources(s2, "p1").some((x) => x.instanceId === nex.instanceId), "コスト3ネクサスの効果は発揮されない")
    // Lv1では止まらない
    const s3 = game("u11-036-lv1")
    put(s3, "p2", C036, 1)
    s3.players.p1.hand = [MAGIC3]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0 }) === null, "Lv1では止まらない")
    // アタックステップでは止まらない
    const s4 = game("u11-036-attack-phase")
    put(s4, "p2", C036, 2)
    const atk4 = put(s4, "p1", VANILLA, 1)
    s4.players.p1.hand = [FLASH_MAGIC]
    attack(s4, "p1", atk4)
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0 }) === null, "アタックステップのコスト3マジックは止まらない")
    // Q6935：トラッシュで発揮するコスト3マジックの効果も止まる（場所を問わない）
    const s5 = game("u11-036-trash-magic")
    put(s5, "p2", C036, 2)
    s5.players.p1.trashCards = [MAGIC3]
    const reserve5 = s5.players.p1.reserve
    resolveAction(s5, "p1", null, { type: "moveCards", from: "trash", dest: "cast", pay: "cost", count: 1 })
    assert(s5.players.p1.trashCards.includes(MAGIC3) && s5.players.p1.reserve === reserve5, "トラッシュのコスト3マジック効果は発揮されない（Q6935）")
    // 036がいなければ同じ入口で使える
    const s6 = game("u11-036-trash-magic-free")
    s6.players.p1.trashCards = [MAGIC3]
    resolveAction(s6, "p1", null, { type: "moveCards", from: "trash", dest: "cast", pay: "cost", count: 1 })
    assert(s6.players.p1.reserve === reserve5 - 2, "036がいなければトラッシュのコスト3マジックを使える（コスト3-コア1）")
}

console.log("=== 5. BS43-039: 煌臨・煌起導・煌臨中アタック時 ===")
{
    const s = game("u11-039", true)
    const host = put(s, "p1", WHITE1, 1)
    const opp = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", WHITE_SBURST)
    s.players.p1.hand = [C039, BURST_CARD]
    attack(s, "p1", host)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "手札から煌臨")
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.candidates?.includes(opp.instanceId)) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: opp.instanceId }) === null, "Sバーストの対象を選ぶ")
        } else if (pc.options) {
            const opt = pc.options.find((o) => o.includes("セット")) ?? pc.options[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択「${opt}」`)
        } else if (pc.kind === "card" && pc.cardIndices?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "セットするバーストを選ぶ")
        } else if (pc.candidates?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "候補を選ぶ")
        } else break
    }
    assert(host.cardId === C039, "煌臨して重なった")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "trash", "[ソウルコア]をトラッシュに置いた")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === WHITE_SBURST), "白Sバーストがただちに発動した")
    assert(s.players.p1.burst === BURST_CARD, "バースト発動後、手札のバーストをセットできた")

    const s2 = game("u11-039-attack")
    const self = put(s2, "p1", C039, 2)
    self.kourinOrigins = [WHITE1]
    const opp2 = put(s2, "p2", VANILLA, 1)
    attack(s2, "p1", self)
    assert(s2.players.p2.hand.includes(VANILLA) && !s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "煌臨を持たない相手1体を手札に戻す")
    const s3 = game("u11-039-attack-neg")
    const self3 = put(s3, "p1", C039, 2)
    self3.kourinOrigins = [WHITE1]
    put(s3, "p2", C039, 1)
    attack(s3, "p1", self3)
    assert(s3.players.p2.field.spirits.some((x) => x.cardId === C039), "《煌臨》を持つ相手は戻らない")
}

console.log("=== 6. BS43-059: 果物停止・アタック時2節 ===")
{
    const s = game("u11-059-stop")
    const fruit = put(s, "p2", FRUIT, 1)
    const base = getCard(FRUIT).levels[0]!.bp!
    assert(effectiveBp(s, "p2", fruit) === base + 2000, "停止前は果物のオーラが効く")
    put(s, "p1", C059, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", fruit) === base, "カード名に「果物」を含む相手スピリットの効果は発揮しない")
    const s2 = game("u11-059-attack")
    const self = put(s2, "p1", C059, 3)
    const nex = put(s2, "p1", NEXUS3, 0)
    put(s2, "p2", FRUIT, 1)
    const reserve0 = s2.players.p1.reserve
    attack(s2, "p1", self)
    assert(s2.players.p2.deck[0] === FRUIT, "果物1体をデッキの上に戻すことで")
    assert(s2.players.p1.reserve === reserve0 + 1, "ボイドからコア1個をリザーブに置く")
    assert(nex.cores === 1, "Lv2：ボイドからコア1個を自分のネクサスに置く")
    // 【装甲：青】を持つ「果物」は止まらない（059は青。entryActive側と継続効果側で判定を揃える）
    const sA = game("u11-059-armor")
    const fruitA = put(sA, "p2", FRUIT, 1)
    put(sA, "p2", ARMOR_GRANT, 8) // Lv3：自分のスピリットすべてに【装甲：赤/紫/緑/黄/青】
    put(sA, "p1", C059, 1)
    refreshLevelAsOverrides(sA)
    assert(effectiveBp(sA, "p2", fruitA) === base + 2000, "【装甲：青】持ちの果物はオーラが止まらない")
    assert(effectSources(sA, "p2").some((x) => x.instanceId === fruitA.instanceId), "【装甲：青】持ちの果物は発生源からも外れない")
}

console.log("=== 7. BS43-064: アタック時ドロー破棄・系統破棄でドロー ===")
{
    const s = game("u11-064", true)
    const self = put(s, "p1", C064, 3)
    s.players.p1.hand = [C059] // 異合
    const hand0 = s.players.p1.hand.length
    attack(s, "p1", self)
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        const idx = s.players.p1.hand.indexOf(C059)
        if (idx >= 0 && pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "異合のスピリットカードを破棄する")
        } else if (pc.options) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }) === null, "選択に答える")
        } else if (pc.candidates?.length) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "候補を選ぶ")
        } else break
    }
    assert(s.players.p1.trashCards.includes(C059), "系統を持つスピリットカードを破棄した")
    assert(s.players.p1.hand.length === hand0 + 1, `ドロー→破棄→追加ドローで手札+1（実際${s.players.p1.hand.length}）`)
    // 系統が合わないと追加ドローなし
    const s2 = game("u11-064-neg")
    const self2 = put(s2, "p1", C064, 3)
    s2.players.p1.hand = [VANILLA]
    attack(s2, "p1", self2)
    assert(s2.players.p1.hand.length === 1, "系統が合わない破棄ではドローしない")
    // このスピリット以外の効果での破棄では出ない
    const s3 = game("u11-064-other")
    put(s3, "p1", C064, 3)
    const other = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [C059]
    resolveAction(s3, "p1", other, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(s3.players.p1.hand.length === 0, "このスピリット以外の効果での破棄では出ない")
}

console.log("=== 8. BS43-081: ボイドコアの置き先変更・Lv2破壊時 ===")
{
    const s = game("u11-081")
    const nex = put(s, "p1", C081, 0)
    const reserve0 = s.players.p2.reserve
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(nex.cores === 2 && s.players.p2.reserve === reserve0, "相手のコアの置き先だけがこのネクサスに変わる")
    const ownReserve0 = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.reserve === ownReserve0 + 1 && nex.cores === 2, "自分のコア増加には掛からない")

    const s2 = game("u11-081-lv2")
    put(s2, "p1", C081, 2)
    put(s2, "p1", PURPLE, 1)
    const opp = put(s2, "p2", VANILLA, 3)
    const oppReserve0 = s2.players.p2.reserve
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { color: "purple" } })
    assert(opp.cores === 1 && s2.players.p2.reserve === oppReserve0 + 2, "相手スピリットのコア2個を相手のリザーブに置く")
}

console.log("=== 9. BS43-CP02/CP03 共通: 煌封印・条件無視・破壊耐性 ===")
for (const cp of [CP02, CP03]) {
    const s = game(`u11-${cp}-koufuuin`, true)
    const self = put(s, "p1", cp, 3)
    const cpDestroyer = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", cpDestroyer, { type: "destroy", count: 1, filter: { nameContains: "輝石十二晶" } })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === self.instanceId), `${cp}は効果で破壊されない`)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [ANGEL]
    attack(s, "p1", atk)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパスして優先権が戻る")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: self.instanceId })
    assert(err === null, `${cp}は煌臨元になるとき条件を無視できる (${err})`)
    if (s.pendingChoice?.options?.includes("ライフに置く")) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "煌封印でライフに置く")
        assert(s.players.p1.life === 6, "煌封印：[ソウルコア]をライフに置ける")
    }
    assert(self.cardId === ANGEL, `${cp}に重なった`)
}

console.log("=== 10. BS43-CP02 輝石奥義・地: 相手バーストをデッキ下に戻して回復 ===")
{
    const s = game("u11-cp02")
    const self = put(s, "p1", CP02, 1)
    s.players.p1.trashCards = [WHITE1, WHITE1, WHITE1]
    placeBurst(s, "p2", BURST_CARD)
    attack(s, "p1", self)
    assert(!self.isRested, "相手バーストを戻すことで回復する")
    assert(s.players.p2.burst === null && s.players.p2.deck[s.players.p2.deck.length - 1] === BURST_CARD, "相手バースト1つをデッキの下に戻した")
    const s2 = game("u11-cp02-noburst")
    const self2 = put(s2, "p1", CP02, 1)
    s2.players.p1.trashCards = [WHITE1, WHITE1, WHITE1]
    attack(s2, "p1", self2)
    assert(self2.isRested, "バーストが無ければ使えない")
    const s3 = game("u11-cp02-mixed")
    const self3 = put(s3, "p1", CP02, 1)
    s3.players.p1.trashCards = [WHITE1, WHITE1, VANILLA]
    placeBurst(s3, "p2", BURST_CARD)
    attack(s3, "p1", self3)
    assert(self3.isRested && s3.players.p2.burst === BURST_CARD, "トラッシュ条件を満たさなければ発揮しない")
}

console.log("=== 11. BS43-CP03 輝石奥義・地: アタック中に無償使用でブロックされない（Q7153） ===")
{
    // アタック中のフラッシュで無償使用→ブロックされない。2枚目は無償にならない
    const s = game("u11-cp03", true)
    const self = put(s, "p1", CP03, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [YELLOW0, YELLOW0, YELLOW0]
    s.players.p1.hand = [FLASH_MAGIC, FLASH_MAGIC]
    const reserve0 = s.players.p1.reserve
    attack(s, "p1", self)
    assert(!s.pendingChoice, "アタック宣言の時点ではマジック使用を聞かれない（Q7153）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでマジック使用")
    assert(s.pendingChoice?.options?.includes("コストを支払わずに使用する") === true, "無償使用するか聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "コストを支払わずに使用する" }) === null, "無償で使う")
    assert(s.players.p1.reserve === reserve0, "コストを支払っていない")
    assert(s.timedEffects.some((t) => JSON.stringify(t.content).includes("unblockable")), "無償使用でブロックされないが付いた")
    // 2枚目は無償にならない（1バトルに1枚）
    let guard = 0
    while (s.isFlashTiming && s.priorityPlayer !== "p1" && !s.pendingChoice && guard++ < 10) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "優先権パス")
    }
    const handIdx = s.players.p1.hand.indexOf(FLASH_MAGIC)
    assert(handIdx >= 0, "2枚目が手札にある")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: handIdx }) === null, "2枚目を使用")
    assert(!s.pendingChoice?.options?.includes("コストを支払わずに使用する"), "2枚目は無償使用を聞かれない")
    assert(s.players.p1.reserve === reserve0 - 3, "2枚目はコストを支払った")
    guard = 0
    while (s.isFlashTiming && !s.pendingChoice && guard++ < 10) handleAction(s, s.priorityPlayer, { type: "pass" })
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null || s.battle?.blockerInstanceId !== blocker.instanceId, "このターンの間ブロックされない")
    // コストを払って使ったときはブロックされないにならない
    const sP = game("u11-cp03-paid", true)
    const selfP = put(sP, "p1", CP03, 1)
    const blockerP = put(sP, "p2", VANILLA, 1)
    sP.players.p1.trashCards = [YELLOW0, YELLOW0, YELLOW0]
    sP.players.p1.hand = [FLASH_MAGIC]
    const reserveP = sP.players.p1.reserve
    attack(sP, "p1", selfP)
    assert(handleAction(sP, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sP, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでマジック使用")
    assert(handleAction(sP, "p1", { type: "resolveChoice", option: "コストを支払って使用する" }) === null, "あえて払って使う")
    assert(sP.players.p1.reserve === reserveP - 3, "コストを支払った")
    assert(!sP.timedEffects.some((t) => JSON.stringify(t.content).includes("unblockable")), "払って使ったときはブロックされないにならない")
    guard = 0
    while (sP.isFlashTiming && !sP.pendingChoice && guard++ < 10) handleAction(sP, sP.priorityPlayer, { type: "pass" })
    assert(handleAction(sP, "p2", { type: "block", instanceId: blockerP.instanceId }) === null, "ブロックできる")
    // メイン効果は使えない（Q7154）：アタック中はメイン効果のみのマジックを使用できない
    const sM = game("u11-cp03-main", true)
    const selfM = put(sM, "p1", CP03, 1)
    sM.players.p1.trashCards = [YELLOW0, YELLOW0, YELLOW0]
    sM.players.p1.hand = [MAIN_MAGIC]
    const reserveM = sM.players.p1.reserve
    attack(sM, "p1", selfM)
    assert(handleAction(sM, "p2", { type: "pass" }) === null, "p2パス")
    const errM = handleAction(sM, "p1", { type: "castMagic", handIndex: 0 })
    assert(errM !== null && sM.players.p1.hand.includes(MAIN_MAGIC) && sM.players.p1.reserve === reserveM, "メイン効果は無償使用できない（Q7154）")
    // トラッシュ条件を満たさないと無償にならない（使うときに見る）
    const sT = game("u11-cp03-trash", true)
    const selfT = put(sT, "p1", CP03, 1)
    sT.players.p1.trashCards = [YELLOW0, YELLOW0, VANILLA]
    sT.players.p1.hand = [FLASH_MAGIC]
    const reserveT = sT.players.p1.reserve
    attack(sT, "p1", selfT)
    assert(handleAction(sT, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sT, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでマジック使用")
    assert(!sT.pendingChoice?.options?.includes("コストを支払わずに使用する"), "トラッシュ条件を満たさないと無償使用を聞かれない")
    assert(sT.players.p1.reserve === reserveT - 3, "通常コストを支払った")
    assert(!sT.timedEffects.some((t) => JSON.stringify(t.content).includes("unblockable")), "ブロックされないは付かない")
}

console.log("=== 12. BS43-RV028: 赤シンボル追加・強襲代替支払い ===")
{
    const s = game("u11-rv028-symbol")
    put(s, "p1", RV028, 1)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) >= 1, "自分のメインステップに赤シンボル1つを追加")
    const s2 = game("u11-rv028-alt", true)
    const alt = put(s2, "p1", RV028, 1)
    const kyoshu = put(s2, "p1", KYOSHU, 1)
    attack(s2, "p1", kyoshu)
    let guard = 0
    while (s2.pendingChoice && guard++ < 10) {
        const pc = s2.pendingChoice
        if (pc.options) {
            const opt = pc.options.find((o) => o.includes("ディノゾール")) ?? pc.options[0]!
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", option: opt }) === null, `支払い方「${opt}」`)
        } else if (pc.candidates?.length) {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "候補を選ぶ")
        } else break
    }
    assert(alt.isRested && !kyoshu.isRested, "ネクサスが無くても自身を疲労させて強襲を払える")
    const s3 = game("u11-rv028-rested")
    const alt3 = put(s3, "p1", RV028, 1)
    alt3.isRested = true
    const kyoshu3 = put(s3, "p1", KYOSHU, 1)
    attack(s3, "p1", kyoshu3)
    assert(kyoshu3.isRested, "このスピリットが疲労しているときは選べない")
}

console.log("=== 13. BS43-RV031: Sバースト召喚・大強襲・青シンボル分破棄増 ===")
{
    const s = game("u11-rv031-burst")
    placeBurst(s, "p1", RV031)
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV031), "相手の効果で相手の手札が増えた後に無償召喚")
    const s2 = game("u11-rv031-lv3")
    const self = put(s2, "p1", RV031, 4)
    put(s2, "p1", BLUE0, 1)
    put(s2, "p1", NEXUS3, 0)
    const deck0 = s2.players.p2.deck.length
    attack(s2, "p1", self)
    assert(!self.isRested, "ネクサスを疲労させて回復する")
    assert(s2.players.p2.deck.length === deck0 - 7, `青シンボル2つで5+2枚破棄（実際${deck0 - s2.players.p2.deck.length}）`)
    const s3 = game("u11-rv031-lv2")
    const self3 = put(s3, "p1", RV031, 2)
    put(s3, "p1", NEXUS3, 0)
    const deck3 = s3.players.p2.deck.length
    attack(s3, "p1", self3)
    assert(s3.players.p2.deck.length === deck3 - 5, "Lv2では破棄は5枚のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1942）")
