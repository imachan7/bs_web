// smoke パート1781（十二神皇編の手書きデータ漏れ修正：BS38-X05・BS36-060・BS39-RV008）
import { act, assert, createGame, createInstance, effectiveBp, getCard, refreshLevelAsOverrides } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const MAUCHU = "BS38-X05" // 子の十二神皇マウチュー（黄・コスト2・Lv1 1コア BP3000）
const WOLF = "BS36-060" // 狼魔神（白・異魔神ブレイヴ・BP3000・左右合体条件 コスト4以下）
const SHIBELZA = "BS39-RV008" // 一番槍のシベルザ（緑・コスト3・Lv1 1コア BP3000／Lv2 3コア BP5000）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 1コア BP1000・効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    const expected: [string, string][] = [
        [MAUCHU, "子の十二神皇マウチュー"],
        [WOLF, "狼魔神"],
        [SHIBELZA, "一番槍のシベルザ"],
        [VAN, "ロクケラトプス"],
    ]
    for (const [id, name] of expected) assert(getCard(id).name === name, `${id} は ${name}`)
}

function setup(
    seed: string,
    opts?: {
        turnPlayer?: PlayerId
        phase?: GameState["phase"]
        p1Spirits?: { card: string; cores: number }[]
        p2Spirits?: { card: string; cores: number }[]
        p1Hand?: string[]
        p1SoulCore?: "reserve" | "life"
    },
): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.turn = 3
    s.turnPlayer = opts?.turnPlayer ?? "p1"
    s.priorityPlayer = s.turnPlayer
    s.phase = opts?.phase ?? "attack"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.trashCores = 0
        p.hand = []
        p.deck = Array.from({ length: 30 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.ultimates = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
        p.soulCore = null
    }
    if (opts?.p1SoulCore === "reserve") s.players.p1.soulCore = { zone: "reserve" }
    else if (opts?.p1SoulCore === "life") s.players.p1.soulCore = { zone: "life" }
    for (const x of opts?.p1Spirits ?? []) {
        s.players.p1.field.spirits.push(createInstance(x.card, s.turn - 1, x.cores))
    }
    for (const x of opts?.p2Spirits ?? []) {
        s.players.p2.field.spirits.push(createInstance(x.card, s.turn - 1, x.cores))
    }
    if (opts?.p1Hand) s.players.p1.hand = [...opts.p1Hand]
    refreshLevelAsOverrides(s)
    return s
}

function combineImajin(s: GameState, host: CardInstance, braveId: string, slot: "left" | "right"): void {
    const brave = createInstance(braveId, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot, instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS38-X05-e1: 召喚時【封印】は任意（確認が出て断れる） ===")
{
    // 1a. 動く場面：「【封印】する」を選ぶとライフにソウルコアが移る
    const s1 = setup("bs38-x05-yes", { phase: "main", p1Hand: [MAUCHU], p1SoulCore: "reserve" })
    assert(act(s1, "p1", { type: "summon", handIndex: 0, paySources: [] }) === null, "マウチューを召喚（ソウルコアはリザーブに残す）")
    assert(s1.pendingChoice?.kind === "option", `【封印】の確認が出る（実際: ${s1.pendingChoice?.kind ?? "none"}）`)
    assert(act(s1, "p1", { type: "resolveChoice", option: "【封印】する" }) === null, "「【封印】する」を選べる")
    assert(s1.players.p1.soulCore?.zone === "life", "ライフにソウルコアが置かれた")
    assert(s1.players.p1.life === 6, `ライフが1増えた（${s1.players.p1.life}）`)

    // 1b. 動かない場面：「【封印】しない」を選ぶとリザーブのまま
    const s2 = setup("bs38-x05-no", { phase: "main", p1Hand: [MAUCHU], p1SoulCore: "reserve" })
    assert(act(s2, "p1", { type: "summon", handIndex: 0, paySources: [] }) === null, "マウチューを召喚（断る側）")
    assert(s2.pendingChoice?.kind === "option", "【封印】の確認が出る（断る側）")
    assert(act(s2, "p1", { type: "resolveChoice", option: "【封印】しない" }) === null, "「【封印】しない」を選べる")
    assert(s2.players.p1.soulCore?.zone === "reserve", "断るとソウルコアはリザーブのまま")
    assert(s2.players.p1.life === 5, `断るとライフも増えない（${s2.players.p1.life}）`)
}

console.log("=== 2. BS36-060-e1/e2: 狼魔神の右合体アタック時・左合体ブロック時 BP+5000（aura） ===")
{
    // 2a. 右合体：アタック中は BP+5000（素1000 + 合体3000 + 5000 = 9000）
    const s1 = setup("bs36-060-right-atk", { phase: "attack", p1Spirits: [{ card: VAN, cores: 1 }] })
    const h1 = s1.players.p1.field.spirits[0]!
    combineImajin(s1, h1, WOLF, "right")
    assert(effectiveBp(s1, "p1", h1) === 4000, `アタック前は合体BP 4000（${effectiveBp(s1, "p1", h1)}）`)
    assert(act(s1, "p1", { type: "attack", instanceId: h1.instanceId }) === null, "右合体でアタック")
    assert(effectiveBp(s1, "p1", h1) === 9000, `右合体アタック中は BP+5000 で 9000（${effectiveBp(s1, "p1", h1)}）`)

    // 2b. 右合体（動かない場面）：ブロック中は +5000 されない（4000のまま）
    const s2 = setup("bs36-060-right-blk", {
        turnPlayer: "p2",
        phase: "attack",
        p1Spirits: [{ card: VAN, cores: 1 }],
        p2Spirits: [{ card: VAN, cores: 1 }],
    })
    const h2 = s2.players.p1.field.spirits[0]!
    const opp2 = s2.players.p2.field.spirits[0]!
    combineImajin(s2, h2, WOLF, "right")
    assert(act(s2, "p2", { type: "attack", instanceId: opp2.instanceId }) === null, "相手がアタック（右合体ブロック検証）")
    for (let i = 0; i < 4 && s2.battle?.blockerInstanceId === null; i++) {
        const err = act(s2, s2.priorityPlayer, { type: "pass" })
        if (err !== null) assert(act(s2, "p1", { type: "block", instanceId: h2.instanceId }) === null, "右合体でブロック")
    }
    assert(effectiveBp(s2, "p1", h2) === 4000, `右合体ブロック中は +5000 されず 4000（${effectiveBp(s2, "p1", h2)}）`)

    // 2c. 左合体：ブロック中は BP+5000（9000）
    const s3 = setup("bs36-060-left-blk", {
        turnPlayer: "p2",
        phase: "attack",
        p1Spirits: [{ card: VAN, cores: 1 }],
        p2Spirits: [{ card: VAN, cores: 1 }],
    })
    const h3 = s3.players.p1.field.spirits[0]!
    const opp3 = s3.players.p2.field.spirits[0]!
    combineImajin(s3, h3, WOLF, "left")
    assert(act(s3, "p2", { type: "attack", instanceId: opp3.instanceId }) === null, "相手がアタック（左合体ブロック検証）")
    for (let i = 0; i < 4 && s3.battle?.blockerInstanceId === null; i++) {
        const err = act(s3, s3.priorityPlayer, { type: "pass" })
        if (err !== null) assert(act(s3, "p1", { type: "block", instanceId: h3.instanceId }) === null, "左合体でブロック")
    }
    assert(effectiveBp(s3, "p1", h3) === 9000, `左合体ブロック中は BP+5000 で 9000（${effectiveBp(s3, "p1", h3)}）`)

    // 2d. 左合体（動かない場面）：アタック中は +5000 されない（4000のまま）
    const s4 = setup("bs36-060-left-atk", { phase: "attack", p1Spirits: [{ card: VAN, cores: 1 }] })
    const h4 = s4.players.p1.field.spirits[0]!
    combineImajin(s4, h4, WOLF, "left")
    assert(act(s4, "p1", { type: "attack", instanceId: h4.instanceId }) === null, "左合体でアタック")
    assert(effectiveBp(s4, "p1", h4) === 4000, `左合体アタック中は +5000 されず 4000（${effectiveBp(s4, "p1", h4)}）`)
}

console.log("=== 3. BS39-RV008-e3: 一番槍のシベルザ【封印時】Lv2アタック時 BP+6000（aura） ===")
{
    // 3a. 動く場面：【封印時】Lv2(3コア・素BP5000)でアタック中 → 11000。アタック中にLv1へ下がると aura なので即座に切れる
    const s1 = setup("bs39-rv008-fuuin", { phase: "attack", p1Spirits: [{ card: SHIBELZA, cores: 3 }], p1SoulCore: "life" })
    const sh1 = s1.players.p1.field.spirits[0]!
    assert(effectiveBp(s1, "p1", sh1) === 5000, `アタック前は Lv2 BP 5000（${effectiveBp(s1, "p1", sh1)}）`)
    assert(act(s1, "p1", { type: "attack", instanceId: sh1.instanceId }) === null, "封印時 Lv2 でアタック")
    assert(effectiveBp(s1, "p1", sh1) === 11000, `封印時 Lv2 アタック中は BP+6000 で 11000（${effectiveBp(s1, "p1", sh1)}）`)
    sh1.cores = 1
    refreshLevelAsOverrides(s1)
    assert(effectiveBp(s1, "p1", sh1) === 3000, `アタック中に Lv1 へ下がると +6000 が切れて 3000（${effectiveBp(s1, "p1", sh1)}）`)

    // 3b. 動かない場面：非封印時（ソウルコアがリザーブ）は Lv2 アタック中でも 5000 のまま
    const s2 = setup("bs39-rv008-no-fuuin", { phase: "attack", p1Spirits: [{ card: SHIBELZA, cores: 3 }], p1SoulCore: "reserve" })
    const sh2 = s2.players.p1.field.spirits[0]!
    assert(act(s2, "p1", { type: "attack", instanceId: sh2.instanceId }) === null, "非封印時 Lv2 でアタック")
    assert(effectiveBp(s2, "p1", sh2) === 5000, `非封印時は +6000 されず 5000（${effectiveBp(s2, "p1", sh2)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1781）")
