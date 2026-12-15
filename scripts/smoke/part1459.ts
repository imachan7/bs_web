// smoke パート1459（BS34 u06：BS34-XX01 戦国龍神テンカフブ N3・BS34-071 オワリノセカイ F35）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"

const TENKAFUBU = "BS34-XX01" // 戦国龍神テンカフブ（赤・アルティメット・コスト7）
const OWARI = "BS34-071" // オワリノセカイ（6色・ネクサス・コスト4）
const GOD_ZEX = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・スピリット・コスト8）
const TENSEI = "BS33-029" // 戦国六武将テンセイ（緑・アルティメット・コスト6・ソウルドライブLv3-5）
const BAKERU = "BS33-049" // 戦国六武将バケルカッツェ（黄・アルティメット・コスト6・ソウルドライブLv3-5）
const SENRYU = "BS33-X04" // 戦国六武将センリュウカク（白・アルティメット・コスト8・ソウルドライブLv4-5）
const JENNET = "BS33-021" // 伝令ジェネット（緑・スピリット・Lv2:自分のソウルドライブ効果発揮後リザーブ+3）
const ZAKURO = "BS33-031" // ザクロカブトカゲ（白・スピリット・ソウルコアありで超装甲:赤/青付与・Lv1 BP2000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ Lv1:1/1000, Lv2:2/3000, Lv3:3/4000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TENKAFUBU).name === "戦国龍神テンカフブ" && getCard(TENKAFUBU).type === "ultimate", "TENKAFUBUは赤アルティメット")
    assert(getCard(OWARI).name === "オワリノセカイ" && getCard(OWARI).type === "nexus", "OWARIはネクサス")
    assert(getCard(GOD_ZEX).name === "天魔王ゴッド・ゼクス" && getCard(GOD_ZEX).type === "spirit", "GOD_ZEXはスピリット")
    assert(getCard(TENSEI).name === "戦国六武将テンセイ" && getCard(TENSEI).type === "ultimate", "TENSEIは緑アルティメット")
    assert(getCard(BAKERU).name === "戦国六武将バケルカッツェ" && getCard(BAKERU).type === "ultimate", "BAKERUは黄アルティメット")
    assert(getCard(SENRYU).name === "戦国六武将センリュウカク" && getCard(SENRYU).type === "ultimate", "SENRYUは白アルティメット")
    assert(getCard(JENNET).name === "伝令ジェネット" && getCard(JENNET).type === "spirit", "JENNETはスピリット")
    assert(getCard(ZAKURO).name === "ザクロカブトカゲ" && getCard(ZAKURO).type === "spirit", "ZAKUROはスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. XX01-1・XX01-2: 召喚条件と手札の戦国六武将コスト置換 ===")
{
    const s = game("xx01-cost")
    s.players.p1.life = 4
    s.players.p1.hand = [TENKAFUBU, TENSEI]
    const failSummon = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(failSummon !== null, "ライフ4では戦国龍神テンカフブは召喚できない")

    s.players.p1.life = 3
    const okSummon = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(okSummon === null, "ライフ3なら戦国龍神テンカフブを召喚できる")
    assert(effectiveCost(s, "p1", getCard(TENSEI), true) === 3, "メインステップ中、手札の戦国六武将のコストは自分のライフ(3)になる")
    // テンカフブ(赤シンボル1)で軽減されたコスト6（置換は効かずライフ3にはならない）
    assert(effectiveCost(s, "p1", getCard(TENKAFUBU), true) === 6, "名前に戦国六武将を含まないアルティメットは置換されない")

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップへ移行")
    assert(effectiveCost(s, "p1", getCard(TENSEI), true) === 6, "アタックステップでは戦国六武将のコスト置換は効かない")
}

console.log("=== 2. N3 動く場面: 他個体ソウルドライブ順次選択・コスト無視・soulDriveActivated 発火 ===")
{
    const s = game("n3-ok", true)
    s.players.p1.life = 3
    s.players.p1.reserve = 2
    const tenkafubu = putUltimate(s, "p1", TENKAFUBU, 3, true) // Lv4・ソウルコアあり
    const tensei = putUltimate(s, "p1", TENSEI, 1) // 緑 Lv3・ソウルコアなし
    const bakeru = putUltimate(s, "p1", BAKERU, 1) // 黄 Lv3・ソウルコアなし
    putSpirit(s, "p1", JENNET, 2) // Lv2: 自分のソウルドライブ効果発揮後リザーブ+3

    handleAction(s, "p1", { type: "nextPhase" })
    const atk = handleAction(s, "p1", { type: "attack", instanceId: tenkafubu.instanceId })
    assert(atk === null, "テンカフブがアタック宣言できる")
    assert(s.pendingChoice?.kind === "option", "テンカフブのソウルドライブ発動確認が出る")
    const confirmOpt = s.pendingChoice?.options?.find((o) => o.includes("発動") || o.includes("使う") || o.includes("はい"))
    assert(confirmOpt !== undefined, "発動する選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: confirmOpt! })

    // 2体候補なので対象選択の PendingChoice が立つ
    assert(s.pendingChoice?.kind === "target", "他アルティメット2体から1体目を選ぶ選択待ちが出る")
    assert(s.pendingChoice?.candidates.includes(bakeru.instanceId) === true, "バケルカッツェが候補に含まれる")
    assert(s.pendingChoice?.candidates.includes(tensei.instanceId) === true, "テンセイが候補に含まれる")

    // 1体目：バケルカッツェを選ぶ（ライフ3→6、その後伝令ジェネット発火でリザーブ+3）
    handleAction(s, "p1", { type: "resolveChoice", instanceId: bakeru.instanceId })
    assert(s.players.p1.life === 6, "バケルカッツェのソウルドライブがコスト無視で発揮し、ライフが6になる")
    // 残る候補はテンセイ1体のみなので自動選択され、placeCores(spread) の選択待ちまたは解決へ進む
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option") {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else {
            break
        }
    }
    assert(s.players.p1.soulCore?.zone === "removed", "テンカフブのソウルコアはゲームから除外されている")
    // 伝令ジェネット3回（バケルカッツェ・テンセイ・テンカフブ）でリザーブが 2 + 9 = 11
    assert(s.players.p1.reserve === 11, `他個体ごと＋自身のsoulDriveActivatedで伝令ジェネットが3回発火（リザーブ=${s.players.p1.reserve}）`)
    const totalFieldCores = s.players.p1.field.ultimates.reduce((acc, u) => acc + u.cores, 0) + s.players.p1.field.spirits.reduce((acc, u) => acc + u.cores, 0)
    assert(totalFieldCores > 7, `テンセイのソウルドライブでもボイドからコアが増えている（場のコア合計=${totalFieldCores}）`)
}

console.log("=== 3. N3 動かない場面: 同色重複排除・Lv不足・同名除外・0体時発動不可 ===")
{
    // 3a: 同色2体（バケルカッツェ2体）は1体だけ発揮して終了
    const s1 = game("n3-same-color", true)
    s1.players.p1.life = 3
    const tenkafubu1 = putUltimate(s1, "p1", TENKAFUBU, 3, true)
    const b1 = putUltimate(s1, "p1", BAKERU, 1)
    putUltimate(s1, "p1", BAKERU, 1)
    putSpirit(s1, "p1", JENNET, 2)
    const reserveBefore = s1.players.p1.reserve

    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: tenkafubu1.instanceId })
    const opt1 = s1.pendingChoice?.options?.find((o) => o.includes("発動") || o.includes("使う") || o.includes("はい"))
    assert(opt1 !== undefined, "同色2体でも1体目は発動確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: opt1! })
    assert(s1.pendingChoice?.kind === "target" && s1.pendingChoice.candidates.length === 2, "同色2体が候補に出る")
    handleAction(s1, "p1", { type: "resolveChoice", instanceId: b1.instanceId })
    assert(s1.pendingChoice === null, "1体目解決後、同色の2体目は色重複のため候補に出ず終了する")
    // 伝令ジェネットはバケルカッツェ1体＋テンカフブ自身の2回（+6）のみ。2体目も発火していたら+9になる
    assert(s1.players.p1.reserve === reserveBefore + 6, `同色2体目は不発で伝令ジェネットは2回分(+6)のみ（実際=${s1.players.p1.reserve - reserveBefore}）`)

    // 3b: Lv不足のセンリュウカク(Lv3)と別のテンカフブしかいない→発揮可能0体なのでソウルドライブ自体が発動不可
    const s2 = game("n3-none", true)
    const tenkafubu2 = putUltimate(s2, "p1", TENKAFUBU, 3, true)
    putUltimate(s2, "p1", TENKAFUBU, 3) // 同名は除外
    putUltimate(s2, "p1", SENRYU, 1) // Lv3（ソウルドライブはLv4･Lv5）

    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: tenkafubu2.instanceId })
    assert(s2.pendingChoice === null, "発揮できる他アルティメットが0体なら発動確認が出ず、発動できない")
    assert(s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === tenkafubu2.instanceId, "ソウルコアも除外されない")
}

console.log("=== 4. 071-1・F35 動く場面: 最高Lv扱いと最高BPスピリットのみブロック可能（同点可） ===")
{
    const s = game("f35-ok")
    putNexus(s, "p1", OWARI, 3) // Lv2
    const zex = putSpirit(s, "p1", GOD_ZEX, 1) // 素Lv1
    assert(currentLevel(zex).level === 1, "メインステップではゴッド・ゼクスはLv1")

    const oppHigh1 = putSpirit(s, "p2", VANILLA, 3) // Lv3 BP4000
    const oppHigh2 = putSpirit(s, "p2", VANILLA, 3) // Lv3 BP4000（同点最高BP）
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000

    handleAction(s, "p1", { type: "nextPhase" })
    assert(currentLevel(zex).level === 3, "自分のアタックステップではゴッド・ゼクスが最高Lv(3)として扱われる")

    handleAction(s, "p1", { type: "attack", instanceId: zex.instanceId })
    assert(canBlock(s, "p2", oppHigh1, "p1", zex) === null, "最高BPの相手スピリット1はブロックできる")
    assert(canBlock(s, "p2", oppHigh2, "p1", zex) === null, "同点の最高BP相手スピリット2もブロックできる")
    assert(canBlock(s, "p2", oppLow, "p1", zex) !== null, "最高BPより低い相手スピリットはブロックできない")
}

console.log("=== 5. F35 動かない場面: 最高BP疲労時は誰も不可・アルティメット不可・超装甲で防げない ===")
{
    const s = game("f35-ng")
    putNexus(s, "p1", OWARI, 3) // Lv2
    const zex = putSpirit(s, "p1", GOD_ZEX, 1)

    const oppHighestRested = putSpirit(s, "p2", VANILLA, 3) // Lv3 BP4000
    oppHighestRested.isRested = true
    const oppSecond = putSpirit(s, "p2", VANILLA, 2) // Lv2 BP3000（回復中だが最高BPではない）
    const oppUlt = putUltimate(s, "p2", TENSEI, 1) // BP10000（アルティメット）
    const oppSuperArmor = putSpirit(s, "p2", ZAKURO, 1, true) // Lv1 BP2000・超装甲:赤/青

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: zex.instanceId })

    assert(canBlock(s, "p2", oppSecond, "p1", zex) !== null, "最高BPスピリットが疲労していても、2番目の回復スピリットではブロックできない（Q22726）")
    assert(canBlock(s, "p2", oppUlt, "p1", zex) !== null, "相手のアルティメットではブロックできない（Q22724）")
    assert(canBlock(s, "p2", oppSuperArmor, "p1", zex) !== null, "超装甲持ちの低BPスピリットでも制限は防げずブロックできない（Q22725）")
}

console.log("すべてのチェックに合格しました 🎉（part1459）")
