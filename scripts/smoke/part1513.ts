// smoke パート1513（BSC20_24 u17：BSC22-125〜130・BSC22-X02、F22 moveCoresFromSpirit・F25 destroy.eachFilter・F26 coreDrainAllOthers）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ELIXIR = "BSC22-125" // シャドウエリクサー（紫・magic・コスト4）
const TELESCOPE = "BSC22-126" // キラーテレスコープ（紫・magic・コスト4）
const CHAOS_DRAW = "BSC22-127" // カオスドロー（紫・magic・コスト5）
const POISON = "BSC22-128" // ポイズンシュート（紫・magic・コスト5）
const CHANGING = "BSC22-129" // チェンジングコア（紫・magic・コスト5）
const COFFIN = "BSC22-130" // ダークコフィン（紫・magic・コスト7）
const DESPERADO = "BSC22-X02" // 魔界七将デスペラード（紫・spirit・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・spirit・コスト1）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・ultimate・コスト4・Lv3 BP6000）
const KYOKA_BP = "BS19-009" // 【強化】BP破壊上限+1000（赤・spirit・コスト5・Lv1 BP4000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・nexus）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ELIXIR).name === "シャドウエリクサー" && getCard(ELIXIR).type === "magic", "ELIXIRはシャドウエリクサー")
    assert(getCard(TELESCOPE).name === "キラーテレスコープ" && getCard(TELESCOPE).type === "magic", "TELESCOPEはキラーテレスコープ")
    assert(getCard(CHAOS_DRAW).name === "カオスドロー" && getCard(CHAOS_DRAW).type === "magic", "CHAOS_DRAWはカオスドロー")
    assert(getCard(POISON).name === "ポイズンシュート" && getCard(POISON).type === "magic", "POISONはポイズンシュート")
    assert(getCard(CHANGING).name === "チェンジングコア" && getCard(CHANGING).type === "magic", "CHANGINGはチェンジングコア")
    assert(getCard(COFFIN).name === "ダークコフィン" && getCard(COFFIN).type === "magic", "COFFINはダークコフィン")
    assert(getCard(DESPERADO).name === "魔界七将デスペラード" && getCard(DESPERADO).type === "spirit", "DESPERADOは魔界七将デスペラード")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(KYOKA_BP).type === "spirit" && getCard(KYOKA_BP).colors.includes("red"), "KYOKA_BPは赤スピリット")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
}

function game(seed: string, interactive = false, withSoulCore = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    if (withSoulCore) {
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.soulCore = { zone: "reserve" }
    }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F22（BSC22-129 チェンジングコア）：対話あり・ソウルコア確認＋別々の2体へ配分 ===")
{
    const s = game("f22-interactive", true, true)
    const src = putSpirit(s, "p2", VANILLA, 3)
    const d1 = putSpirit(s, "p2", VANILLA, 1)
    const d2 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.soulCore = { zone: "instance", instanceId: src.instanceId }
    s.players.p1.hand.push(CHANGING)

    const e0 = handleAction(s, "p1", {
        type: "castMagic",
        handIndex: s.players.p1.hand.length - 1,
        timing: "flash",
    })
    assert(e0 === null, `チェンジングコア使用成功: ${e0}`)
    // ① 対象スピリット選択
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "①対象スピリット選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: src.instanceId }) === null, "対象選択成功")
    // ② 移す個数選択（0〜2個のみ。3個は選択肢にない）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "②個数選択待ち")
    assert(s.pendingChoice?.options?.length === 3 && !s.pendingChoice.options.includes("3個"), "0〜2個の選択肢のみ（3個不可）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "2個" }) === null, "2個を選択")
    // ③ 相手（持ち主）にソウルコア確認
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "③相手にソウルコア確認")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "相手がソウルコアを含めるを選択")
    // ④ 1個目（ソウルコア）を d1 へ、2個目（通常コア）を d2 へ分けて置く（Q26147）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "④1個目の置き先選択待ち")
    assert(!s.pendingChoice?.candidates.includes(src.instanceId), "指定したスピリット自身は置き先候補に入らない")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: d1.instanceId }) === null, "1個目をd1へ")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "④2個目の置き先選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: d2.instanceId }) === null, "2個目をd2へ")

    assert(s.pendingChoice === null, "選択完了")
    assert(src.cores === 1, `元のスピリットは残り1個（実際:${src.cores}）`)
    assert(d1.cores === 2 && d2.cores === 2, `d1/d2に1個ずつ配分（d1:${d1.cores}, d2:${d2.cores}）`)
    assert(
        s.players.p2.soulCore?.zone === "instance" && s.players.p2.soulCore.instanceId === d1.instanceId,
        "ソウルコアがd1へ移動した",
    )
}

console.log("=== 2. F22（BSC22-129）：0個消滅（Q26146）と動かない場面 ===")
{
    // 2個移して0個になれば消滅
    const s = game("f22-vanish", false, false)
    const src = putSpirit(s, "p2", VANILLA, 2)
    const dst = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(CHANGING)
    assert(
        handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" }) === null,
        "チェンジングコア使用成功",
    )
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === src.instanceId), "コア0個になったスピリットが消滅（Q26146）")
    assert(dst.cores === 3, `移し先に2個追加（実際:${dst.cores}）`)

    // 同じフィールドに他のスピリットがいない（アルティメット・ネクサス・反対側スピリットのみ）なら移せない
    const s2 = game("f22-no-dest", false, false)
    const onlyOpp = putSpirit(s2, "p2", VANILLA, 3)
    const oppUlt = putUltimate(s2, "p2", ULT, 1)
    const oppNex = putNexus(s2, "p2", NEXUS, 1)
    const ownSp = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(CHANGING)
    assert(
        handleAction(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1, timing: "flash" }) === null,
        "使用自体は可能",
    )
    assert(onlyOpp.cores === 3 && oppUlt.cores === 1 && oppNex.cores === 1 && ownSp.cores === 1, "アルティメット・ネクサス・自軍には移せない")

    // 両陣営にスピリットが0体なら使用不可
    const s3 = game("f22-no-target", false, false)
    putUltimate(s3, "p2", ULT, 1)
    s3.players.p1.hand.push(CHANGING)
    const e3 = handleAction(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1, timing: "flash" })
    assert(e3 !== null, "両陣営スピリット0体なら使用不可")
}

console.log("=== 3. F25（BSC22-130 ダークコフィン）：Q26148・対話あり・動かない場面 ===")
{
    // 相手疲労スピリット＋相手疲労アルティメットを同時破壊（対話あり）
    const s = game("f25-both-opp", true, false)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1, true)
    const oppSp2 = putSpirit(s, "p2", VANILLA, 1, true)
    putUltimate(s, "p2", ULT, 1, true)
    const oppReady = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p1.hand.push(COFFIN)
    const ec1 = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(ec1 === null, `ダークコフィン使用成功: ${ec1}`)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "疲労スピリット2体から選択")
    assert(!s.pendingChoice?.candidates.includes(oppReady.instanceId), "回復スピリットは候補外")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp1.instanceId }) === null, "oppSp1を選択")
    assert(s.pendingChoice === null, "アルティメット1体は自動確定して解決")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "oppSp1が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "oppSp2は残る")
    assert(s.players.p2.field.ultimates.length === 0, "相手疲労アルティメットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppReady.instanceId), "回復スピリットは破壊されない")

    // Q26148：相手疲労スピリット不在→自分の疲労スピリットと相手の疲労アルティメットを破壊
    const s2 = game("f25-q26148", false, false)
    const ownRested = putSpirit(s2, "p1", VANILLA, 1, true)
    putSpirit(s2, "p2", VANILLA, 1, false) // 回復状態
    putUltimate(s2, "p2", ULT, 1, true)
    s2.players.p1.hand.push(COFFIN)
    assert(
        handleAction(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1, timing: "flash" }) === null,
        "ダークコフィン使用成功（Q26148）",
    )
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === ownRested.instanceId), "自分の疲労スピリットが破壊された（Q26148）")
    assert(s2.players.p2.field.ultimates.length === 0, "相手の疲労アルティメットが破壊された")
    assert(s2.players.p2.field.spirits.length === 1, "相手の回復スピリットは残る")

    // 動かない場面：回復状態のみなら使用不可
    const s3 = game("f25-no-rested", false, false)
    putSpirit(s3, "p2", VANILLA, 1, false)
    putUltimate(s3, "p2", ULT, 1, false)
    s3.players.p1.hand.push(COFFIN)
    assert(
        handleAction(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1, timing: "flash" }) !== null,
        "疲労状態のスピリット・アルティメットが0体なら使用不可",
    )

    // 片方のみ候補（疲労アルティメットのみ）なら片方のみ破壊
    const s4 = game("f25-one-side", false, false)
    putUltimate(s4, "p2", ULT, 1, true)
    s4.players.p1.hand.push(COFFIN)
    assert(
        handleAction(s4, "p1", { type: "castMagic", handIndex: s4.players.p1.hand.length - 1, timing: "flash" }) === null,
        "片方のみ候補でも使用可能",
    )
    assert(s4.players.p2.field.ultimates.length === 0, "疲労アルティメットだけ破壊された")
}

console.log("=== 4. F25（eachFilter の BP上限加算）：赤【強化】が eachFilter 内の maxBp に効く ===")
{
    const s = game("f25-bp-bonus", false, false)
    putSpirit(s, "p1", KYOKA_BP, 1) // BP破壊上限 +1000
    putUltimate(s, "p2", ULT, 1) // Lv3 BP6000
    resolveAction(
        s,
        "p1",
        null,
        {
            type: "destroy",
            count: 1,
            eachFilter: [{ maxBp: 5000, kinds: ["ultimate"] }],
        },
        "BP上限加算テスト",
        ["red"],
        "magic",
    )
    assert(s.players.p2.field.ultimates.length === 0, "【強化】+1000でBP6000のアルティメットがmaxBp:5000のeachFilterで破壊された")
}

console.log("=== 5. F26（BSC22-X02 魔界七将デスペラード）：通常召喚・ソウルコア召喚＋対話 ===")
{
    // 通常召喚（ソウルコア不使用）：両陣営の他スピリットから1個ずつ除去し、消滅数ぶんボイドから自身へ置く
    const s = game("f26-normal", false, true)
    const ownOther = putSpirit(s, "p1", VANILLA, 1)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1)
    const oppSp2 = putSpirit(s, "p2", VANILLA, 2)
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    const oppNex = putNexus(s, "p2", NEXUS, 1)
    s.players.p1.hand.push(DESPERADO)
    const e = handleAction(s, "p1", {
        type: "summon",
        handIndex: s.players.p1.hand.length - 1,
        cores: 1,
    })
    assert(e === null, `デスペラード通常召喚成功: ${e}`)
    const desp = s.players.p1.field.spirits.find((x) => x.cardId === DESPERADO)
    assert(desp !== undefined, "デスペラードが場にいる")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownOther.instanceId), "自分の他スピリットが1個取られて消滅")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "相手スピリット1が1個取られて消滅")
    assert(oppSp2.cores === 1, `ソウルコア不使用時は相手も1個のみ除去（残り:${oppSp2.cores}）`)
    assert(oppUlt.cores === 1 && oppNex.cores === 1, "アルティメット・ネクサスからは取らない")
    assert(desp!.cores === 3, `初期1＋消滅2体ぶんボイドから2個＝3個（実際:${desp!.cores}）`)

    // ソウルコア召喚（対話あり）：相手のみ3個ずつ、自分は1個ずつ。相手ソウルコア持ちで確認が出る
    const s2 = game("f26-soul", true, true)
    const ownOther2 = putSpirit(s2, "p1", VANILLA, 2)
    const oppSoulSp = putSpirit(s2, "p2", VANILLA, 4)
    const opp3 = putSpirit(s2, "p2", VANILLA, 3)
    s2.players.p2.soulCore = { zone: "instance", instanceId: oppSoulSp.instanceId }
    s2.players.p1.hand.push(DESPERADO)
    const e2 = handleAction(s2, "p1", {
        type: "summon",
        handIndex: s2.players.p1.hand.length - 1,
        cores: 1,
        paySoulCoreFromReserve: true,
    })
    assert(e2 === null, `デスペラードソウルコア召喚成功: ${e2}`)
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.pid === "p2", "相手スピリットのソウルコア確認待ち")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "相手がソウルコアを含めるを選択")
    assert(s2.pendingChoice === null, "確認完了")
    const desp2 = s2.players.p1.field.spirits.find((x) => x.cardId === DESPERADO)
    assert(ownOther2.cores === 1, `自分スピリットは1個のみ除去（残り:${ownOther2.cores}）`)
    assert(oppSoulSp.cores === 1 && (s2.players.p2.soulCore as { zone: string } | null)?.zone === "reserve", "相手スピリットからソウルコア込み3個除去")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "相手コア3個のスピリットが消滅")
    assert(desp2!.cores === 2, `初期1＋消滅1体ぶんボイドから1個＝2個（実際:${desp2!.cores}）`)
}

console.log("=== 6. 既存の器で書いた4枚（BSC22-125〜128）の基本確認 ===")
{
    // BSC22-125：ソウルコア支払いでライフ+1＆1ドロー
    const s = game("e125", false, true)
    const lifeBefore = s.players.p1.life
    const handBefore = s.players.p1.hand.length
    s.players.p1.hand.push(ELIXIR)
    assert(
        handleAction(s, "p1", {
            type: "castMagic",
            handIndex: s.players.p1.hand.length - 1,
            timing: "flash",
            paySoulCoreFromReserve: true,
        }) === null,
        "シャドウエリクサー使用成功",
    )
    assert(s.players.p1.life === lifeBefore + 1, "ライフ+1")
    assert(s.players.p1.hand.length === handBefore + 1, "ソウルコア支払いで1ドロー")

    // BSC22-126：ソウルコア支払いで自分のスピリットすべてBP+3000（アルティメットは上がらない）
    const s2 = game("e126", false, true)
    const ownSp = putSpirit(s2, "p1", VANILLA, 1)
    const ownUlt = putUltimate(s2, "p1", ULT, 1)
    const bpSp0 = effectiveBp(s2, "p1", ownSp)
    const bpUlt0 = effectiveBp(s2, "p1", ownUlt)
    s2.players.p1.hand.push(TELESCOPE)
    assert(
        handleAction(s2, "p1", {
            type: "castMagic",
            handIndex: s2.players.p1.hand.length - 1,
            timing: "main",
            paySoulCoreFromReserve: true,
        }) === null,
        "キラーテレスコープ使用成功",
    )
    assert(effectiveBp(s2, "p1", ownSp) === bpSp0 + 3000, "自分スピリットBP+3000")
    assert(effectiveBp(s2, "p1", ownUlt) === bpUlt0, "自分アルティメットはBP上がらない")

    // BSC22-127：ソウルコア支払いで疲労相手スピリット全破壊＆破壊数ドロー
    const s3 = game("e127", false, true)
    putSpirit(s3, "p2", VANILLA, 1, true)
    putSpirit(s3, "p2", VANILLA, 1, true)
    putUltimate(s3, "p2", ULT, 1, true)
    const h3 = s3.players.p1.hand.length
    s3.players.p1.hand.push(CHAOS_DRAW)
    assert(
        handleAction(s3, "p1", {
            type: "castMagic",
            handIndex: s3.players.p1.hand.length - 1,
            timing: "main",
            paySoulCoreFromReserve: true,
        }) === null,
        "カオスドロー使用成功",
    )
    assert(s3.players.p2.field.spirits.length === 0 && s3.players.p2.field.ultimates.length === 1, "疲労スピリット2体のみ破壊")
    assert(s3.players.p1.hand.length === h3 + 2, "破壊した2体ぶん2ドロー")

    // BSC22-128：ソウルコア支払いで同じスピリットから合計3個除去
    const s4 = game("e128", false, true)
    const oppSp = putSpirit(s4, "p2", VANILLA, 4)
    s4.players.p1.hand.push(POISON)
    assert(
        handleAction(s4, "p1", {
            type: "castMagic",
            handIndex: s4.players.p1.hand.length - 1,
            timing: "flash",
            paySoulCoreFromReserve: true,
        }) === null,
        "ポイズンシュート使用成功",
    )
    assert(oppSp.cores === 1, `ソウルコア支払いで合計3個除去（残り:${oppSp.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1513）")
