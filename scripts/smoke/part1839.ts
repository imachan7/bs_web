// smoke パート1839（PROMO16 u01：F2 スピリットソウル付与／F4 重複しない手札召喚／F7 バースト上書き不可・u01 全9枚発火確認）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    destroySpirit,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { matchesTarget } from "../../shared/rules"
import { setBurstDenial } from "../../shared/rules/setBurst"
import type { CardData } from "../../server/src/type"

const JACKAL = "P16-01" // ジャッコール（赤・コスト3・皇獣）
const BLOODBONE = "P16-02" // 黒死竜ブラッドボーン（紫・コスト4・死竜）
const SWALLOW = "P16-05" // ナイトスワロウ（緑・コスト4・爪鳥）
const KAMOSHIKA = "P16-07" // ミノカモシカ（青・コスト3・異合）
const GRIFFIN = "P16-08" // 庚獣皇ビクトリーグリフィン（赤・コスト6・十冠/皇獣/爪鳥）
const BELGIAN = "P16-12" // 癸の跳獣ベルジアン（緑・コスト4・十冠/遊精/爪鳥）
const EXEDRA = "P16-13" // エグゼドラ（赤・コスト1・新生/竜人/皇獣）
const TANPOPO = "P16-15" // 華王 蒲公英（黄・コスト8・戦姫/楽族）
const STEAM = "P16-22" // 蒸気竜スチームドラゴン（紫・コスト3・妖蛇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const BRAVE = "KF-08" // マッハ・ツイスター（ブレイヴ・合体条件コスト4以上）
const ULT_RED = "BS29-X03" // 究極輝神アルティメット・オーバーレイ（赤アルティメット・コスト9・赤軽減6）
// 絞り込みだけを借りるテスト用カード（効果なし）
const BIG_T = "ZTEST1839-BIG" // BP4000・コスト5
const JUKAN_T = "ZTEST1839-JUKAN" // 系統：十冠・コスト1
const NEXUS_T = "ZTEST1839-NEXUS"

function temp(cardId: string, name: string, opts: Partial<CardData> = {}): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["皇獣"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...opts,
    } as CardData)
}
temp(BIG_T, "テスト大型", { cost: 5, levels: [{ level: 1, cores: 1, bp: 4000 }] })
temp(JUKAN_T, "テスト十冠", { cost: 1, family: ["十冠"] })
temp(NEXUS_T, "テストネクサス", { type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }] })

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [JACKAL, "ジャッコール"],
        [BLOODBONE, "黒死竜ブラッドボーン"],
        [SWALLOW, "ナイトスワロウ"],
        [KAMOSHIKA, "ミノカモシカ"],
        [GRIFFIN, "庚獣皇ビクトリーグリフィン"],
        [BELGIAN, "癸の跳獣ベルジアン"],
        [EXEDRA, "エグゼドラ"],
        [TANPOPO, "華王 蒲公英"],
        [STEAM, "蒸気竜スチームドラゴン"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
    assert(getCard(VANILLA).cost === 1 && getCard(BRAVE).type === "brave" && getCard(ULT_RED).type === "ultimate", "補助カードの種別・コスト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, cardId: string): number => s.players[pid].field.spirits.filter((sp) => sp.cardId === cardId).length

console.log("=== 1. P16-01：アタック時、皇獣の数だけBP3000以下を破壊＋《封印時》ドロー ===")
{
    const s = game("p1601-ok")
    const atk = put(s, "p1", JACKAL, 1)
    put(s, "p1", EXEDRA, 1) // 皇獣2体目
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", BIG_T, 1) // BP4000は対象外
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = []
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === BIG_T, "e1動く：皇獣2体ぶんBP3000以下2体を破壊し、BP4000は残る")
    assert(s.players.p1.hand.length === 1, "e1動く：《封印時》で1枚ドロー")

    const s2 = game("p1601-noseal")
    const atk2 = put(s2, "p1", JACKAL, 1)
    put(s2, "p2", VANILLA, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "e1：皇獣が自身だけなら破壊は1体")
    assert(s2.players.p1.hand.length === 0, "e1動かない：封印していないとドローしない")
}

console.log("=== 2. P16-02：召喚時コア除去（通常／ソウルコア払い）＋【合体時】Lv2ネクサス破壊 ===")
{
    const s = game("p1602-normal")
    const o1 = put(s, "p2", VANILLA, 2) // コスト1
    const o2 = put(s, "p2", BIG_T, 2) // コスト5は対象外
    const reserveBefore = s.players.p2.reserve
    s.players.p1.hand = [BLOODBONE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ブラッドボーン召喚が通る")
    assert(o1.cores === 1 && o2.cores === 2, "e1動く：コスト3以下の相手スピリットすべてのコア1個ずつをリザーブへ")
    assert(s.players.p2.reserve === reserveBefore + 1, "e1：取り除いたコアは相手のリザーブへ")

    const s2 = game("p1602-soul")
    const big = put(s2, "p2", BIG_T, 2) // コスト5でもフィールドのコア1個の対象になる
    const small = put(s2, "p2", VANILLA, 2)
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = [BLOODBONE]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true }) === null, "ソウルコア払い召喚が通る")
    assert(big.cores + small.cores === 3, "e1動く：ソウルコア払いなら相手フィールドのコア1個だけをリザーブへ")

    const s3 = game("p1602-nexus")
    const host = put(s3, "p1", BLOODBONE, 3) // Lv2
    const brave = createInstance(BRAVE, s3.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s3.players.p1.field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s3)
    putNexus(s3, "p2", NEXUS_T, 0) // コアなし
    putNexus(s3, "p2", NEXUS_T, 2) // コアありは対象外
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s3.players.p2.field.nexuses.length === 1 && s3.players.p2.field.nexuses[0]!.cores === 2, "e2動く：【合体時】Lv2でコアの置かれていない相手ネクサス1つを破壊")

    const s4 = game("p1602-nexus-ng")
    const alone = put(s4, "p1", BLOODBONE, 3) // Lv2だが合体していない
    putNexus(s4, "p2", NEXUS_T, 0)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: alone.instanceId })
    assert(s4.players.p2.field.nexuses.length === 1, "e2動かない：合体していないとネクサスを破壊しない")
}

console.log("=== 3. P16-05：《封印時》アタックステップ中コスト2／【神速】／召喚時コア+1 ===")
{
    const s = game("p1605-cost")
    s.players.p1.soulCore = { zone: "life" }
    assert(effectiveCost(s, "p1", getCard(SWALLOW)) === 4, "e1動かない：メインステップではコスト4のまま")
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(SWALLOW)) === 2, "e1動く：《封印時》お互いのアタックステップ中はコスト2")
    const s2 = game("p1605-cost-ng")
    s2.phase = "attack"
    s2.players.p1.soulCore = { zone: "reserve" }
    assert(effectiveCost(s2, "p1", getCard(SWALLOW)) === 4, "e1動かない：封印していないとアタックステップでもコスト4")

    const s3 = game("p1605-summon")
    const ally = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [SWALLOW]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "ナイトスワロウ召喚が通る（e2【神速】持ち）")
    const total = s3.players.p1.field.spirits.reduce((n, sp) => n + sp.cores, 0)
    assert(total === ally.cores + 2, "e3動く：召喚時にボイドからコア1個を自分のスピリットに置く")
}

console.log("=== 4. P16-07：召喚時ドロー→破棄／《封印時》Lv2シンボル青2 ===")
{
    const s = game("p1607-summon")
    s.players.p1.hand = [KAMOSHIKA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ミノカモシカ召喚が通る")
    assert(s.players.p1.deck.length === 39 && s.players.p1.hand.length === 1, "e1動く：1枚ドローして手札1枚を破棄")

    const s2 = game("p1607-symbol")
    const inst = put(s2, "p1", KAMOSHIKA, 3) // Lv2
    s2.players.p1.soulCore = { zone: "life" }
    refreshLevelAsOverrides(s2)
    assert(JSON.stringify(inst.symbolsOverrideContinuous ?? []) === JSON.stringify(["blue", "blue"]), "e2動く：《封印時》Lv2でシンボルが青2つ")
    const s3 = game("p1607-symbol-ng")
    const inst3 = put(s3, "p1", KAMOSHIKA, 3)
    s3.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s3)
    assert((inst3.symbolsOverrideContinuous ?? []).length !== 2, "e2動かない：封印していないとシンボルは青2つにならない")
}

console.log("=== 5. P16-08：召喚時BP5000以下すべて破壊＋破壊数ぶんコア／《封印時》Lv2緑シンボル追加 ===")
{
    const s = game("p1608-summon")
    put(s, "p2", VANILLA, 1)
    put(s, "p2", BIG_T, 1) // BP4000
    s.players.p1.hand = [GRIFFIN]
    s.players.p1.reserve = 12
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "グリフィン召喚が通る")
    const griffin = s.players.p1.field.spirits.find((sp) => sp.cardId === GRIFFIN)!
    assert(s.players.p2.field.spirits.length === 0, "e1動く：BP5000以下の相手スピリットすべてを破壊")
    assert(griffin.cores === 3, "e1動く：破壊した2体ぶんボイドからコア2個をこのスピリットに置く")

    const s2 = game("p1608-symbol")
    const inst = put(s2, "p1", GRIFFIN, 3) // Lv2
    s2.players.p1.soulCore = { zone: "life" }
    refreshLevelAsOverrides(s2)
    assert((inst.symbolsAddedContinuous ?? []).includes("green"), "e2動く：《封印時》Lv2で緑シンボル1つを追加")
    const s3 = game("p1608-symbol-ng")
    const inst3 = put(s3, "p1", GRIFFIN, 3)
    s3.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s3)
    assert(!(inst3.symbolsAddedContinuous ?? []).includes("green"), "e2動かない：封印していないと緑シンボルは追加されない")
}

console.log("=== 6. P16-12：アタック時リザーブ+1（＋神皇/十冠がいればもう1）／Lv2疲労戻し ===")
{
    const s = game("p1612-attack")
    const atk = put(s, "p1", BELGIAN, 3) // Lv2
    put(s, "p1", JUKAN_T, 1) // 十冠
    const rested = put(s, "p2", VANILLA, 1)
    rested.isRested = true
    const fresh = put(s, "p2", VANILLA, 1)
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p1.reserve === reserveBefore + 2, "e1動く：ボイドからリザーブへ1個＋十冠がいるのでもう1個")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0] === fresh, "e2動く：Lv2で疲労状態の相手スピリット1体を手札に戻す")

    const s2 = game("p1612-alone")
    const atk2 = put(s2, "p1", BELGIAN, 1) // Lv1・他に神皇/十冠なし
    const reserveBefore2 = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.players.p1.reserve === reserveBefore2 + 1, "e1：他に神皇/十冠がいなければリザーブ+1だけ")
}

console.log("=== 7. F2 P16-13：竜人/皇獣すべてに【スピリットソウル：赤】を与える ===")
{
    const s = game("p1613-grant")
    put(s, "p1", EXEDRA, 1) // 自身も皇獣
    put(s, "p1", JACKAL, 1) // 皇獣
    put(s, "p1", VANILLA, 1) // 系統外（戦竜）
    // 赤シンボルは場に3つ。アルティメット（コスト9・赤軽減6）は通常9-3=6、
    // 付与分（エグゼドラ自身＋ジャッコール）で赤+2ぶん軽減が増えて4になる
    assert(effectiveCost(s, "p1", getCard(ULT_RED)) === 4, "e1動く：付与先2体ぶんアルティメット召喚の赤軽減が増える")
    // スピリット召喚には効かない（ジャッコール：コスト3・赤軽減1で2。付与分は乗らない）
    assert(effectiveCost(s, "p1", getCard(JACKAL)) === 2, "e1：スピリット召喚のコストに付与分は乗らない")

    const s2 = game("p1613-ng")
    put(s2, "p1", JACKAL, 1)
    put(s2, "p1", VANILLA, 1)
    assert(effectiveCost(s2, "p1", getCard(ULT_RED)) === 7, "e1動かない：エグゼドラがいなければ付与分は無い（9-2=7）")
}

console.log("=== 8. P16-15：SバーストBP0＋召喚／Lv2バースト保護と上書き不可（F7） ===")
{
    const s = game("p1615-burst")
    placeBurst(s, "p1", TANPOPO)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", BIG_T, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    assert(onField(s, "p1", TANPOPO) === 1, "e1動く：Sバーストでコストを支払わずに召喚される")
    assert(effectiveBp(s, "p2", opp2) === 0, "e1動く：このターンの間、相手のスピリットすべてがBP0")

    const s2 = game("p1615-protect", true)
    put(s2, "p1", TANPOPO, 3) // Lv2
    placeBurst(s2, "p1", VANILLA)
    s2.players.p1.hand = [TANPOPO]
    const denial = setBurstDenial(s2, "p1", 0)
    assert(denial !== null && denial.includes("破棄されない"), "F7動く：上書きセットできない理由が画面判定に出る")
    const err = handleAction(s2, "p1", { type: "setBurst", handIndex: 0 })
    assert(err !== null && s2.players.p1.burst === VANILLA, "F7動く：上書きセットは拒否され、元のバーストが残る")

    const s3 = game("p1615-protect-ng", true)
    put(s3, "p1", TANPOPO, 1) // Lv1では保護なし
    placeBurst(s3, "p1", VANILLA)
    s3.players.p1.hand = [TANPOPO]
    assert(setBurstDenial(s3, "p1", 0) === null, "F7動かない：Lv1では上書きセットできる")
}

console.log("=== 9. F4 P16-22：神皇/十冠召喚時に手札から無償召喚（重複しない）＋召喚時ドロー ===")
{
    const s = game("p1622-unique", true)
    s.players.p1.hand = [JUKAN_T, STEAM, STEAM]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "十冠スピリット召喚が通る")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("手札"), "e1動く：手札からの無償召喚確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "1枚目を承諾")
    while (s.pendingChoice?.kind === "option" && !s.pendingChoice.handFreeSummon) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(onField(s, "p1", STEAM) === 1, "F4動く：同名が2枚あっても召喚されるのは1枚だけ（重複しない）")
    assert(s.pendingChoice === null, "F4動く：2枚目の確認は出ない")
    assert(s.players.p1.deck.length === 39, "e2動く：召喚時にデッキから1枚ドロー")

    const s2 = game("p1622-ng", true)
    s2.players.p1.hand = [VANILLA, STEAM]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.pendingChoice === null && onField(s2, "p1", STEAM) === 0, "e1動かない：神皇/十冠でないスピリット召喚では誘発しない")
}

console.log("=== レビューで足した2点：付与されたスピリットソウルの参照／破棄されないバーストを押し出さない ===")
{
    const s = game("review-soul")
    const jack = put(s, "p1", "P16-01", 1) // ジャッコール（皇獣）
    assert(!matchesTarget(s, "p1", jack, { hasSpiritSoul: true }), "付与が無ければ【スピリットソウル】を持たない")
    put(s, "p1", "P16-13", 1)
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", jack, { hasSpiritSoul: true }), "エグゼドラに与えられたら【スピリットソウル】を持つ")
}
for (const guard of [false, true]) {
    const s = game(`review-burst-${guard}`)
    const bakishim = put(s, "p1", "BSC24-037", 5) // 一角超獣バキシム（破壊時、バーストとしてセットできる）
    if (guard) put(s, "p1", "P16-15", 3) // 華王 蒲公英 Lv2
    s.players.p1.burst = "BS01-002"
    s.players.p1.burstSet = true
    refreshLevelAsOverrides(s)
    destroySpirit(s, "p1", bakishim.instanceId)
    assert(s.players.p1.burst === (guard ? "BS01-002" : "BSC24-037"), guard ? "破棄されないバーストは押し出せない" : "ふだんは、セットしていたバーストを押し出してセットする")
}

console.log("すべてのチェックに合格しました 🎉（part1839）")
